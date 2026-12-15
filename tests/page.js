// Loads the scripts out of tire_data.html, so that the tests run what the browser runs.
// The page itself is rendered by a minimal stand-in for React: enough to click and
// type in it and read the result, without a browser or any packages.

const html = await Bun.file(new URL('../tire_data.html', import.meta.url)).text();
const matchingScript = html.match(/<script id="tire-matching">([\s\S]*?)<\/script>/)[1];
const pageScript = new Bun.Transpiler({
    loader: 'jsx',
    tsconfig: { compilerOptions: { jsx: 'react', jsxFactory: 'React.createElement', jsxFragmentFactory: 'React.Fragment' } },
}).transformSync(html.match(/<script type="text\/babel">([\s\S]*?)<\/script>/)[1]);

export const { identifyTire, findTiresInBothSizes } =
    new Function(matchingScript + '; return { identifyTire, findTiresInBothSizes };')();

// "245/40 R19 98Y Falken XL FK520" → the tire as the API returns it. The season is
// taken from the tag in the name, unless given.
export const tire = (full_name, season) => {
    const [width, profile, diameter] = full_name.match(/^(\d+)\/(\d+) ?R(\d+)/).slice(1).map(Number);
    season ??= /Dubb/.test(full_name) ? 'studded' : /frikt/i.test(full_name) ? 'friction' : 'summer';
    return { width, profile, diameter, full_name, season };
};

// Opens the page with these tires (or names of tires) in the API, and returns ways to
// use and read it
export async function openPage(tires, savedCars = []) {
    const components = new Map();  // where it is in the page → its hooks
    const effects = [];
    let hooks = [], slot = 0, changed = false, app = null, tree = [];

    const React = {
        Fragment: 'fragment',
        createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
        useState(initial) {
            const hook = hooks[slot++] ??= { value: initial };
            return [hook.value, (value) => {
                hook.value = typeof value === 'function' ? value(hook.value) : value;
                changed = true;
            }];
        },
        useEffect(effect, deps) {
            const hook = hooks[slot++] ??= {};
            if (!hook.deps || deps.some((dep, n) => dep !== hook.deps[n])) {
                effects.push(() => { hook.cleanup?.(); hook.cleanup = effect(); });
            }
            hook.deps = deps;
        },
    };
    const ReactDOM = { createRoot: () => ({ render: (element) => { app = element; } }), render: (element) => { app = element; } };
    const answers = { '/api/tires': tires.map(t => typeof t === 'string' ? tire(t) : t), '/api/status': { data_updated_at: null, refresh_error: null } };
    // The server's side of the saved cars, see cars.py (which has tests of its own)
    const server = { cars: structuredClone(savedCars), changes: [], down: false };
    const changeCars = (method, { car, setup }) => {
        server.changes.push([method, car, setup]);
        const others = server.cars.filter(({ name }) => name !== car);
        const setups = (server.cars.find(({ name }) => name === car)?.setups || [])
            .filter(old => JSON.stringify(old) !== JSON.stringify(setup));
        if (method === 'POST') setups.push(setup);
        server.cars = setups.length ? [...others, { name: car, setups }] : others;
    };
    const fetch = async (url, { method, body } = {}) => {
        if (url.startsWith('/api/cars')) {
            if (server.down) return { ok: false, status: 500 };
            if (method) changeCars(method, JSON.parse(body));
            return { ok: true, json: async () => structuredClone(server.cars) };
        }
        return { ok: true, json: async () => answers[url.split('?')[0]] };
    };

    const listeners = { keydown: new Set(), mousedown: new Set() };
    const window = {
        addEventListener: (event, listener) => listeners[event].add(listener),
        removeEventListener: (event, listener) => listeners[event].delete(listener),
        confirm: () => window.confirmAnswer,
        confirmAnswer: true,
    };
    new Function('React', 'ReactDOM', 'document', 'fetch', 'window', 'console', matchingScript + pageScript)(
        React, ReactDOM, { getElementById: () => null }, fetch, window, { error() {} });

    const inPage = new Set();
    const expand = (element, place) => {
        if (element === null || element === undefined || typeof element === 'boolean') return [];
        if (Array.isArray(element)) return element.flatMap((child, i) => expand(child, `${place}/${child?.props?.key ?? i}`));
        if (typeof element !== 'object') return [String(element)];
        if (typeof element.type === 'function') {
            place += ':' + element.type.name;
            inPage.add(place);
            if (!components.has(place)) components.set(place, []);
            hooks = components.get(place);
            slot = 0;
            return expand(element.type(element.props), place);
        }
        return [{ tag: element.type, props: element.props, children: expand(element.props.children, place) }];
    };
    const render = async () => {
        do {
            changed = false;
            inPage.clear();
            tree = expand(app, '');
            for (const [place, gone] of components) {
                if (inPage.has(place)) continue;
                gone.forEach(hook => hook.cleanup?.());
                components.delete(place);
            }
            effects.splice(0).forEach(effect => effect());
            await new Promise(resolve => setTimeout(resolve, 0));
        } while (changed);
    };
    const text = (node) => typeof node === 'string' ? node : node.children.map(text).join('');
    const find = (wanted, nodes = tree) => nodes
        .filter(node => typeof node !== 'string')
        .flatMap(node => [...(wanted(node) ? [node] : []), ...find(wanted, node.children)]);
    const byClass = (name, nodes) => find(node => (node.props.className || '').split(' ').includes(name), nodes);

    // With a floating window open, fields are looked for in it
    const usable = () => byClass('floating-window').length ? byClass('floating-window') : tree;
    const label = (group) => text(find(node => node.tag === 'label', [group])[0]);
    const input = (wanted) => find(node => ['input', 'select'].includes(node.tag),
        [byClass('filter-group', usable()).find(group => label(group) === wanted)])[0];

    await render();
    return {
        server,
        // The labels of the input fields, in order
        fields: () => byClass('filter-group', usable()).map(label),
        async type(label, value) {
            input(label).props.onChange({ target: { value } });
            await render();
        },
        value: (label) => input(label).props.value,
        options: (label) => find(node => node.tag === 'option', [input(label)]).map(text),
        async click(label) {
            const named = (node) => text(node).trim() === label;
            const [submit] = find(node => node.props.type === 'submit' && named(node), usable());
            const clickable = (node) => node.props.onClick && named(node);
            if (!submit) [...find(clickable, usable()), ...find(clickable)][0].props.onClick();
            else if (!submit.props.disabled) find(node => node.tag === 'form', usable())[0].props.onSubmit({ preventDefault() {} });
            await render();
        },
        async press(key) {
            listeners.keydown.forEach(listener => listener({ key }));
            await render();
        },
        // Presses the mouse button on something inside an element with this class
        async mouseDownIn(className) {
            const target = { closest: (selector) => selector === '.' + className ? {} : null };
            listeners.mousedown.forEach(listener => listener({ target }));
            await render();
        },
        listeners: () => listeners.keydown.size + listeners.mousedown.size,
        answerConfirm: (answer) => { window.confirmAnswer = answer; },
        canSave: () => !find(node => node.props.type === 'submit', usable())[0].props.disabled,
        // The floating window: its title, message and [car, [setups]], or null
        carWindow() {
            const [open] = byClass('floating-window');
            return open ? {
                title: text(find(node => node.tag === 'h2', [open])[0]),
                message: [...byClass('window-message', [open]), ...byClass('stats-warning', [open])].map(text).join(' '),
                cars: byClass('car', [open]).map(car => [
                    text(byClass('car-name', [car])[0]), byClass('btn-setup', [car]).map(text),
                ]),
            } : null;
        },
        topButtons: () => find(node => node.tag === 'button', byClass('car-bar')).map(text),
        currentCar: () => byClass('car-current').map(text)[0],
        toggles: () => Object.fromEntries(byClass('checkbox-group').map(node =>
            [text(node).trim(), find(n => n.tag === 'input', [node])[0].props.checked])),
        season: () => byClass('is-on', byClass('season-switch')).map(text).join(),
        stats: () => text(byClass('stats-info')[0]).trim(),
        message: () => byClass('no-results').map(node => text(find(n => n.tag === 'h3', [node])[0]))[0],
        // Two-size mode: [label, [names in size 1], [names in size 2]] per match
        pairs: () => byClass('pair-item').map(item => [
            text(byClass('pair-label', [item])[0]),
            ...byClass('pair-size', [item]).map(side => byClass('pair-tire', [side]).map(text)),
        ]),
        // One-size mode: the tires listed
        listed: () => byClass('tire-item').map(item => text(byClass('tire-name', [item])[0])),
        favorites: () => byClass('favorite-item').map(item => text(byClass('tire-name', [item])[0])),
    };
}
