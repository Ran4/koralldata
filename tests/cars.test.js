import { describe, expect, test } from 'bun:test';
import { openPage } from './page.js';

const size = (width, profile, diameter) => ({ width, profile, diameter });
const BMW = {
    name: 'BMW 340i',
    setups: [
        { front: size(225, 45, 18), rear: size(255, 40, 18) },
        { front: size(225, 50, 17), rear: null },
    ],
};
const VOLVO = { name: 'Volvo V70', setups: [{ front: size(225, 45, 17), rear: null }] };
const TIRES = [
    '225/45 R17 94Y Michelin PILOT SPORT 5 XL FP',
    '225/45 R18 95Y Michelin PILOT SPORT 5 XL FP',
    '225/45 R18 95Y Falken XL FK520',
    '255/40 R18 99Y Michelin PILOT SPORT 5 XL FP',
];

describe('"Ladda bil"', () => {
    test('is the leftmost button at the top', async () => {
        const page = await openPage(TIRES);
        expect(page.topButtons()).toEqual(['Ladda bil', 'Spara däckuppsättning']);
        expect(page.carWindow()).toBeNull();
    });
    test('lists every car with its setups, in alphabetical order', async () => {
        const page = await openPage(TIRES, [VOLVO, BMW]);
        await page.click('Ladda bil');
        expect(page.carWindow()).toEqual({
            title: 'Ladda bil',
            message: '',
            cars: [
                ['BMW 340i', ['4 lika: 225/50R17', '2 fram: 225/45R18  ·  2 bak: 255/40R18']],
                ['Volvo V70', ['4 lika: 225/45R17']],
            ],
        });
    });
    test('lists the setups of a car from the narrowest to the widest', async () => {
        const same = (...front) => ({ front: size(...front), rear: null });
        const page = await openPage(TIRES, [{
            name: 'BMW 340i',
            setups: [
                same(255, 35, 19),
                { front: size(225, 40, 19), rear: size(255, 35, 19) },
                same(225, 45, 18),
                { front: size(225, 45, 18), rear: size(245, 40, 18) },
                same(205, 60, 16),
                same(225, 50, 17),
            ],
        }]);
        await page.click('Ladda bil');
        expect(page.carWindow().cars[0][1]).toEqual([
            '4 lika: 205/60R16',
            '4 lika: 225/50R17',
            '4 lika: 225/45R18',
            '2 fram: 225/45R18  ·  2 bak: 245/40R18',
            '2 fram: 225/40R19  ·  2 bak: 255/35R19',
            '4 lika: 255/35R19',
        ]);
    });
    test('says so when there are no cars', async () => {
        const page = await openPage(TIRES);
        await page.click('Ladda bil');
        expect(page.carWindow().message).toStartWith('Inga sparade bilar än');
    });
    test('four of the same searches for that size', async () => {
        const page = await openPage(TIRES, [BMW, VOLVO]);
        await page.click('Ladda bil');
        await page.click('4 lika: 225/45R17');
        expect(page.carWindow()).toBeNull();
        expect(page.currentCar()).toBe('Volvo V70  ·  4 lika: 225/45R17');
        expect(page.toggles()['2 däck']).toBe(false);
        expect(page.listed()).toEqual([TIRES[0]]);
    });
    test('a staggered setup searches for tires made in both sizes', async () => {
        const page = await openPage(TIRES, [BMW]);
        await page.click('Ladda bil');
        await page.click('2 fram: 225/45R18  ·  2 bak: 255/40R18');
        expect(page.toggles()['2 däck']).toBe(true);
        expect(page.value('Tire 1: Width (mm)')).toBe('225');
        expect(page.value('Tire 2: Width (mm)')).toBe('255');
        expect(page.pairs().map(([name]) => name)).toEqual(['Michelin PILOT SPORT 5']);
    });
    test('four of the same after a staggered setup goes back to one size', async () => {
        const page = await openPage(TIRES, [BMW, VOLVO]);
        await page.click('Ladda bil');
        await page.click('2 fram: 225/45R18  ·  2 bak: 255/40R18');
        await page.click('Ladda bil');
        await page.click('4 lika: 225/45R17');
        expect(page.listed()).toEqual([TIRES[0]]);
    });
    test('keeps the search text and the other toggles', async () => {
        const page = await openPage(TIRES, [BMW]);
        await page.type('Search Brand/Model', 'falken');
        await page.click('Vinterdäck');
        await page.click('Ladda bil');
        await page.click('2 fram: 225/45R18  ·  2 bak: 255/40R18');
        expect(page.value('Search Brand/Model')).toBe('falken');
        expect(page.season()).toBe('Vinterdäck');
    });
    test('the car is no longer shown once the search is for another size', async () => {
        const page = await openPage(TIRES, [VOLVO]);
        await page.click('Ladda bil');
        await page.click('4 lika: 225/45R17');
        await page.type('Width (mm)', '205');
        expect(page.currentCar()).toBeUndefined();
    });
    test.each([
        ['its button', page => page.click('Stäng')],
        ['"Ladda bil" again', page => page.click('Ladda bil')],
        ['Escape', page => page.press('Escape')],
        ['a click elsewhere on the page', page => page.mouseDownIn('results-card')],
    ])('closes with %s, changing nothing', async (_, close) => {
        const page = await openPage(TIRES, [VOLVO]);
        await page.click('Ladda bil');
        expect(page.carWindow()).not.toBeNull();
        await close(page);
        expect(page.carWindow()).toBeNull();
        expect(page.listeners()).toBe(0);
        expect(page.value('Width (mm)')).toBe('');
    });
    test('stays open when something in it is clicked, and for other keys', async () => {
        const page = await openPage(TIRES, [VOLVO]);
        await page.click('Ladda bil');
        await page.mouseDownIn('car-bar');
        await page.press('a');
        expect(page.carWindow()).not.toBeNull();
    });
    test('"Spara däckuppsättning" takes its place', async () => {
        const page = await openPage(TIRES, [VOLVO]);
        await page.click('Ladda bil');
        await page.click('Spara däckuppsättning');
        expect(page.carWindow().title).toBe('Spara däckuppsättning');
    });
    test('deletes a setup, but only if confirmed', async () => {
        const page = await openPage(TIRES, [BMW]);
        await page.click('Ladda bil');
        page.answerConfirm(false);
        await page.click('Ta bort');
        expect(page.server.changes).toEqual([]);
        page.answerConfirm(true);
        await page.click('Ta bort');
        expect(page.server.changes).toEqual([['DELETE', 'BMW 340i', BMW.setups[1]]]);
        expect(page.carWindow().cars).toEqual([['BMW 340i', ['2 fram: 225/45R18  ·  2 bak: 255/40R18']]]);
    });
    test('tells when the server does not answer', async () => {
        const page = await openPage(TIRES, [BMW]);
        page.server.down = true;
        await page.click('Ladda bil');
        expect(page.carWindow()).toMatchObject({ message: 'Kunde inte hämta bilarna från servern.', cars: [] });
    });
});

describe('"Spara däckuppsättning"', () => {
    test('creates a new car with the size searched for', async () => {
        const page = await openPage(TIRES);
        await page.type('Width (mm)', '225/45R17');
        await page.click('Spara däckuppsättning');
        expect(page.fields()).toEqual(['Bil', 'Namn på nya bilen', 'Width (mm)', 'Profile (%)', 'Diameter (inches)']);
        expect(page.canSave()).toBe(false);
        await page.type('Namn på nya bilen', '  Volvo V70 ');
        await page.click('Spara');
        expect(page.server.changes).toEqual([['POST', 'Volvo V70', VOLVO.setups[0]]]);
        expect(page.carWindow()).toBeNull();
        expect(page.currentCar()).toBe('Volvo V70  ·  4 lika: 225/45R17');
    });
    test('starts out staggered when two sizes are searched for', async () => {
        const page = await openPage(TIRES);
        await page.click('2 däck');
        await page.type('Tire 1: Width (mm)', '225/45R18');
        await page.type('Tire 2: Width (mm)', '255/40R18');
        await page.click('Spara däckuppsättning');
        await page.type('Namn på nya bilen', 'BMW 340i');
        await page.click('Spara');
        expect(page.server.changes).toEqual([['POST', 'BMW 340i', BMW.setups[0]]]);
    });
    test('adds a setup to an existing car', async () => {
        const page = await openPage(TIRES, [BMW, VOLVO]);
        await page.click('Spara däckuppsättning');
        expect(page.options('Bil')).toEqual(['Ny bil…', 'BMW 340i', 'Volvo V70']);
        await page.type('Bil', 'Volvo V70');
        expect(page.fields()).not.toContain('Namn på nya bilen');
        await page.type('Width (mm)', '205/55R16');
        await page.click('Spara');
        await page.click('Ladda bil');
        expect(page.carWindow().cars[1]).toEqual(['Volvo V70', ['4 lika: 205/55R16', '4 lika: 225/45R17']]);
    });
    test('suggests the car that is loaded', async () => {
        const page = await openPage(TIRES, [BMW, VOLVO]);
        await page.click('Ladda bil');
        await page.click('4 lika: 225/45R17');
        await page.click('Spara däckuppsättning');
        expect(page.value('Bil')).toBe('Volvo V70');
    });
    test('staggered needs both sizes', async () => {
        const page = await openPage(TIRES, [BMW]);
        await page.click('Spara däckuppsättning');
        await page.type('Bil', 'BMW 340i');
        await page.type('Width (mm)', '225/45R18');
        expect(page.canSave()).toBe(true);
        await page.click('Staggered (olika fram och bak)');
        expect(page.canSave()).toBe(false);
        await page.type('Bak: Width (mm)', '255/40R18');
        expect(page.canSave()).toBe(true);
    });
    test('turning staggered off saves four of the same', async () => {
        const page = await openPage(TIRES, [BMW]);
        await page.click('2 däck');
        await page.type('Tire 1: Width (mm)', '225/45R17');
        await page.type('Tire 2: Width (mm)', '255/40R18');
        await page.click('Spara däckuppsättning');
        await page.type('Bil', 'BMW 340i');
        await page.click('Staggered (olika fram och bak)');
        await page.click('Spara');
        expect(page.server.changes).toEqual([['POST', 'BMW 340i', VOLVO.setups[0]]]);
        expect(page.toggles()['2 däck']).toBe(false);
    });
    test('the same size front and rear is four of the same', async () => {
        const page = await openPage(TIRES, [BMW]);
        await page.click('Spara däckuppsättning');
        await page.type('Bil', 'BMW 340i');
        await page.click('Staggered (olika fram och bak)');
        await page.type('Fram: Width (mm)', '225/45R17');
        await page.type('Bak: Width (mm)', '225/45R17');
        await page.click('Spara');
        expect(page.server.changes).toEqual([['POST', 'BMW 340i', VOLVO.setups[0]]]);
    });
    test('a new name that is taken adds to that car', async () => {
        const page = await openPage(TIRES, [VOLVO]);
        await page.type('Width (mm)', '205/55R16');
        await page.click('Spara däckuppsättning');
        await page.type('Namn på nya bilen', 'volvo v70');
        await page.click('Spara');
        expect(page.server.cars).toHaveLength(1);
        expect(page.currentCar()).toBe('Volvo V70  ·  4 lika: 205/55R16');
    });
    test('stays open, with what was typed, if saving fails', async () => {
        const page = await openPage(TIRES);
        await page.type('Width (mm)', '225/45R17');
        await page.click('Spara däckuppsättning');
        await page.type('Namn på nya bilen', 'Volvo V70');
        page.server.down = true;
        await page.click('Spara');
        expect(page.carWindow().message).toBe('Kunde inte spara uppsättningen.');
        expect(page.value('Namn på nya bilen')).toBe('Volvo V70');
        page.server.down = false;
        await page.click('Spara');
        expect(page.carWindow()).toBeNull();
    });
    test('starts afresh each time it is opened', async () => {
        const page = await openPage(TIRES);
        await page.click('Spara däckuppsättning');
        await page.type('Namn på nya bilen', 'Volvo');
        await page.click('Stäng');
        await page.click('Spara däckuppsättning');
        expect(page.value('Namn på nya bilen')).toBe('');
    });
});
