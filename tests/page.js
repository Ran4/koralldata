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

// "245/40 R19 98Y Falken XL FK520" → the tire as the API returns it
export const tire = (full_name) => {
    const [width, profile, diameter] = full_name.match(/^(\d+)\/(\d+) ?R(\d+)/).slice(1).map(Number);
    return { width, profile, diameter, full_name };
};

// Opens the page with these tires in the API, and returns ways to use and read it
export async function openPage(names) {
    const state = [];
    const effects = [];
    let slot = 0, changed = false, app = null, tree = [];

    const React = {
        Fragment: 'fragment',
        createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
        useState(initial) {
            const i = slot++;
            if (!(i in state)) state[i] = initial;
            return [state[i], (value) => {
                state[i] = typeof value === 'function' ? value(state[i]) : value;
                changed = true;
            }];
        },
        useEffect(effect, deps) {
            const i = slot++;
            if (!state[i] || deps.some((dep, n) => dep !== state[i][n])) effects.push(effect);
            state[i] = deps;
        },
    };
    const ReactDOM = { createRoot: () => ({ render: (element) => { app = element; } }), render: (element) => { app = element; } };
    const answers = { '/api/tires': names.map(tire), '/api/status': { data_updated_at: null, refresh_error: null } };
    const fetch = async (url) => ({ json: async () => answers[url.split('?')[0]] });
    new Function('React', 'ReactDOM', 'document', 'fetch', matchingScript + pageScript)(
        React, ReactDOM, { getElementById: () => null }, fetch);

    const expand = (element) => {
        if (element === null || element === undefined || typeof element === 'boolean') return [];
        if (Array.isArray(element)) return element.flatMap(expand);
        if (typeof element !== 'object') return [String(element)];
        if (typeof element.type === 'function') return expand(element.type(element.props));
        return [{ tag: element.type, props: element.props, children: expand(element.props.children) }];
    };
    const render = async () => {
        do {
            slot = 0;
            changed = false;
            tree = expand(app);
            effects.splice(0).forEach(effect => effect());
            await new Promise(resolve => setTimeout(resolve, 0));
        } while (changed);
    };
    const text = (node) => typeof node === 'string' ? node : node.children.map(text).join('');
    const find = (wanted, nodes = tree) => nodes
        .filter(node => typeof node !== 'string')
        .flatMap(node => [...(wanted(node) ? [node] : []), ...find(wanted, node.children)]);
    const byClass = (name, nodes) => find(node => (node.props.className || '').split(' ').includes(name), nodes);

    await render();
    return {
        // The labels of the input fields, in order
        fields: () => byClass('filter-group').map(text),
        async type(label, value) {
            const group = byClass('filter-group').find(node => text(node) === label);
            find(node => node.tag === 'input', [group])[0].props.onChange({ target: { value } });
            await render();
        },
        value: (label) => find(node => node.tag === 'input', [byClass('filter-group').find(node => text(node) === label)])[0].props.value,
        async click(label) {
            find(node => node.props.onClick && text(node).trim() === label)[0].props.onClick();
            await render();
        },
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
