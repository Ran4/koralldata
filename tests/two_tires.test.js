import { describe, expect, test } from 'bun:test';
import { findTiresInBothSizes, identifyTire, openPage, tire } from './page.js';

const label = (name) => identifyTire(name)?.label;

// The names in the first two groups are real ones from Koralldata (December 2026). The
// other groups use names written the same way, in whatever sizes the test needs.

describe('the same tire, despite different names', () => {
    test.each([
        ['load index and speed', 'Continental PREMCONT7',
            '215/55 R17 98W Continental PremCont7 XL EVc FP', '235/55 R18 100V Continental PremCont7 EVc FP', '205/55 R16 91V Continental PremCont7 EVc'],
        ['XL and rim protection', 'Bridgestone PSPORT',
            '285/35 R20 100Y Bridgestone PSPORT', '205/40 R18 86H Bridgestone PSPORT XL FP'],
        ['markings for different cars', 'Michelin PILOT SPORT 4 S',
            '245/35 R20 95Y Michelin PILOT SPORT 4 S XL FP', '245/35 R20 95Y Michelin PILOT SPORT 4 S XL MO1 FP', '275/35 R19 100Y Michelin PILOT SPORT 4 S XL * FP', '305/30 R20 103Y Michelin PILOT SPORT 4 S XL N0 FP'],
        ['sealant and noise foam', 'Continental SPORTCONT6',
            '275/45 R21 107Y Continental SportCont6 MO EVc FP', '285/40 R22 110Y Continental SportCont6 XL AO EVc FP SIL'],
        ['a load index for twin tires', 'BFGoodrich ALL-TERR T/A KO2',
            '225/75 R16 115S/112S BFGoodrich All-Terr T/A KO2 AllSeas', '245/70 R16 113S/110S BFGoodrich All-Terr T/A KO2 AllSeas', '285/65 R18 121 R/118 R BFGoodrich All-Terr T/A KO2 AllSeas'],
        ['a load index without speed', 'Mazzini SNOW LEOPARD 2',
            '185/55 R15 82 SNOW LEOPARD 2 Mazzini Nordfrikt', '205/55 R16 94T XL SNOWLEOPARD 2 NC Mazzini Nordfrikt'],
        ['a load index after the brand', 'Yokohama V107',
            '245/40 R19 YOKOHAMA 98Y ADVAN Sp V107', '285/35 R19 YOKOHAMA 103Y ADV Sp V107* BMW Rear'],
        ['a space inside the load index', 'Yokohama V105',
            '295/35 R20 YOKOHAMA 105 Y ADV Sp V105 N-0 Rear', '255/40 R20 YOKOHAMA 101 Y ADVAN Sp V105 N-0 Front'],
        ['Goodyear: markings glued to each other', 'Goodyear EAGLE F1 ASYMMETRIC 6',
            '245/40 R19 98Y Goodyear EAG F1 ASY 6 XL FP', '255/45 R20 105Y Goodyear EAG F1 ASY 6 XL SCTFP', '285/45 R21 113Y Goodyear EAG F1 ASY6 * XL'],
        ['Goodyear: markings glued to the model', 'Goodyear EAGLE F1 SUPERSPORT',
            '245/40 R19 98Y Goodyear EAG F1 SUPERSPORTXL FP', '315/30 R21 105Y Goodyear EAG F1 SUPERSPORTNA0FP', '295/30 R21 102Y Goodyear EAGF1SUPERSPORTMGTXLFP', '285/35 R20 104Y Goodyear EAG F1 SUPSPORT F XLFP'],
        ['Goodyear: R1 is a marking, not the SuperSport R', 'Goodyear EAGLE F1 SUPERSPORT',
            '245/40 R19 98Y Goodyear EAG F1 SUPERSPORT R1XL FP', '235/35 R19 94Y Goodyear EAG F1 SUPERSPORTR1XL FP'],
        ['Goodyear: the SuperSport R, with markings glued on', 'Goodyear EAGLE F1 SUPERSPORT R',
            '285/30 R20 99Y Goodyear EAG F1 SUPERSP R XL FP', '245/35 R20 95Y Goodyear EAG F1 SUPERSP RNA2XLFP', '275/35 R20 102Y Goodyear EAG F1 SUPERSP RN0XLFP', '315/30 R21 105Y Goodyear EAG F1 SUPERSPRNA2XLFP'],
        ['Goodyear: ASY, ASYM and no space', 'Goodyear EAGLE F1 ASYMMETRIC 5 run-flat',
            '275/45 R21 110H Goodyear EAG F1 ASYM 5 MOEXLROFSCT RFT', '245/35 R20 95Y Goodyear EAG F1 ASY 5 * XL ROF FP RFT'],
        ['Goodyear: SUV glued on', 'Goodyear EAGLE F1 ASYMMETRIC SUV AT',
            '255/50 R20 109W Goodyear EAG F1 ASY SUV AT JLR XL', '255/50 R20 109W Goodyear EAG F1 ASY SUVATJLRXLSTFP', '235/50 R20 104W Goodyear EAG F1 ASYSUVATJLRXLSCTFP'],
        ['Goodyear: abbreviated in two ways', 'Goodyear VECTOR 4SEASONS G3',
            '205/55 R16 94V Goodyear VEC 4SEASONS G3 XL AllSeas', '255/45 R20 105T Goodyear VEC4SEASG3 XL ST FP AllSeas'],
        ['Goodyear: studded, with the D glued on', 'Goodyear ULTRAGRIP ARCTIC 2 SUV studded',
            '215/65 R17 103T Goodyear UG ARCTIC 2 SUV XL D Dubb', '245/50 R20 105T Goodyear UG ARCTIC 2 SUVXLFPD Dubb'],
        ['Goodyear: + for the car as well as in the model', 'Goodyear ULTRAGRIP PERF+',
            '195/50 R16 88H Goodyear UG PERF + XL FP Frikt', '235/60 R18 103T Goodyear UG PERF + + ST Frikt'],
        ['Nokian: spaces or not', 'Nokian HKPL R5 EV',
            '235/45 R18 98T XL Nokian HkplR5EV Silent Frikt', '235/55 R18 104R XL Nokian Hkpl R5 EV Silent Frikt', '245/50 R19 105 R XL NOKIAN Hkpl R5 EV SilentDr Frikt'],
        ['Nokian: abbreviated or not', 'Nokian HKPL R5',
            '205/55 R16 94R XL Nokian Hkpl R5 Frikt', '205/65 R15 94R Nokian Hakkapeliitta R5 Frikt', '225/40 R18 92T XL Nokian Hkpl R5 Frikt'],
        ['Nokian: load index glued to XL', 'Nokian HKPL 10 EV studded',
            '245/45 R20 103TXL Nokian Hkpl 10 EV StudSilent Dubb', '235/55 R19 105T XL Nokian Hkpl 10 EV Silent Dubb'],
        ['Nokian: Snowproof and Sn.Proof', 'Nokian SNOWPROOF 2 SUV',
            '235/45 R20 100V XL Nokian Snowproof 2 SUV Frikt', '235/50 R20 104V XL Nokian Sn.Proof 2 SUVSilent Frikt'],
        ['Nokian: Nordman mentioned twice', 'Nokian NORDMAN NORTH 9 studded',
            '205/55 R16 94T XL Nordman North 9 Nokian Nordman Dubb'],
        ['Yokohama: many ways to write ADVAN Sport', 'Yokohama V105',
            '295/30 R19 YOKOHAMA 100Y ADVAN Sp V105', '235/40 R19 YOKOHAMA 92Y ADV Sp V105 N0 Front', '245/35 R20 YOKOHAMA 95Y ADVAN Sport V105 Front', '235/60 R18 YOKOHAMA 107W ADVAN Sp V105T'],
        ['Dunlop: the all-season tire that is just called 2', 'Dunlop ALL SEASON 2',
            '195/55 R16 91V Dunlop XL  2 AllSeas', '215/55 R17 98W Dunlop XL ALL SEASON 2'],
        ['Dunlop: SPORTMAXX and SP SPORT MAXX', 'Dunlop SPORT MAXX GT',
            '245/40 R19 94W Dunlop SPORTMAXX GT', '255/35 R19 96Y Dunlop XL SP SPORT MAXX GTAO', '275/45 R18 107Y Dunlop XL SP SPORT MAXXGT J'],
        ['Continental: the brand left out or shortened', 'Continental WINTCONTTS860S',
            '265/40 R21 105V WintContTS860S XL MO1 EVc FP SIL Frikt', '225/35 R20 90W Continental WintContTS860S XL EVc FP Frikt'],
        ['Falken: the letter for a car maker version', 'Falken ZE310',
            '205/55 R16 91V Falken ZE310EC', '205/55 R16 91V Falken ZE310A EC AO'],
        ['Kumho: with or without the WinterCraft name', 'Kumho WI51',
            '205/55 R16 94T WI51 XL NC Kumho Nordfrikt', '245/40 R19 98T WinterCraft ice WI51 XL Kumho Nordfrikt', '235/45 R18 98T Wi51 K-Silent XL Kumho Nordfrikt'],
        ['the season tag missing', 'Falken AS210',
            '215/50 R18 92V Falken AS210', '205/50 R17 93V Falken XL AS210 AllSeas'],
        ['the * inside a name is not a marking', 'Hankook WINTER IPIKE X studded',
            '225/55 R19 103T XL Hankook Winter i*Pike X Dubb'],
    ])('%s', (_, expected, ...names) => {
        expect(names.map(label)).toEqual(names.map(() => expected));
    });
});

describe('different tires, despite similar names', () => {
    test.each([
        ['PRIMACY 4 and 4+', '205/45 R16 83H Michelin PRIMACY 4', '205/45 R16 83W Michelin PRIMACY 4+ FP'],
        ['PILOT SPORT 4 and 4 S', '215/40 R18 89Y Michelin PILOT SPORT 4 XL FP', '215/40 R18 89Y Michelin PILOT SPORT 4 S XL FP'],
        ['PILOT SPORT 4 S and S 5', '275/35 R21 103Y Michelin PILOT SPORT 4 S XL FP', '275/35 R21 103Y Michelin PILOT SPORT S 5 XL K1 FP'],
        ['PILOT SPORT 4 and its all-season version', '235/45 R18 98Y Michelin PILOT SPORT 4 XL FP', '285/45 R22 114Y Michelin PILOT SPORT A/S 4 XL LR'],
        ['PILOT SPORT CUP 2 and CUP 2 R', '245/35 R20 95Y Michelin PILOT SPORT CUP 2 XL', '265/35 R20 102Y Michelin PILOT SPORT CUP 2 R XL MO1'],
        ['PILOT SPORT 5 and 5 ENERGY', '235/45 R18 98Y Michelin PILOT SPORT 5 XL FP', '255/40 R20 101Y Michelin PILOT SPORT 5 ENERGY XL FP'],
        ['PILOT ALPIN 5 and its SUV version', '235/45 R20 100H Michelin PILOT ALPIN 5 XL AO Frikt', '235/45 R20 100V Michelin PILOT ALPIN 5 SUV XL FP Frikt'],
        ['P ZERO, P-ZERO, PZERO5 and PZEROR', '225/35 R19 88Y Pirelli P ZERO XL FP', '225/40 R18 92Y Pirelli P-ZERO XL * FP', '225/40 R18 92Y Pirelli PZERO5 XL FP', '245/35 R19 93Y Pirelli PZEROR XL R1 FP'],
        ['EcoCont6 and 6Q', '215/55 R17 94V Continental EcoCont6 EVc', '215/55 R17 94V Continental EcoCont6Q EVc'],
        ['WintContTS870 and TS870P', '195/60 R16 89H Continental WintContTS870 EVc Frikt', '225/55 R16 99H Continental WintContTS870P XL EVc Frikt'],
        ['ASYMMETRIC 5 and 6', '245/40 R20 99V Goodyear EAG F1 ASY 5 XL FP', '245/40 R19 98Y Goodyear EAG F1 ASY 6 XL FP'],
        ['SUPERSPORT, SUPERSPORT R and SUPERSPORT RS', '225/40 R19 93Y Goodyear EAG F1 SUPERSPORT XLFP', '315/30 R21 105Y Goodyear EAG F1 SUPERSPRNA2XLFP', '275/35 R20 102Y Goodyear EAG F1 SUPERSPRSN0XLFP'],
        ['ULTRAGRIP PERF +, 3 and G1', '245/50 R18 104V Goodyear UG PERF + XL FP Frikt', '215/55 R17 94H Goodyear UG PERF 3 + Frikt', '215/55 R18 95T Goodyear UG PERF G1 + Frikt'],
        ['Nokian R5, R5 SUV and R5 EV', '235/40 R19 96T XL Nokian Hkpl R5 Frikt', '235/60 R17 106R XL Nokian Hkpl R5 SUV Frikt', '235/40 R19 96T XL Nokian Hkpl R5 EV Silent Frikt'],
        ['run-flat and not', '205/55 R16 91W Bridgestone T005', '205/55 R16 91W Bridgestone T005 RFT'],
        ['run-flat written the Continental way', '265/35 R20 99W Continental WintContTS860S XL EVc FP Frikt', '225/45 R19 96V Continental WintContTS860S XL EVc FP SSR'],
        ['studded and not', '205/55 R16 94T Bridgestone SPIKE 3 XL Frikt', '215/60 R17 100T Bridgestone SPIKE 3 XL Dubb'],
        ['the same model name from two brands', '225/45 R18 95Y Firestone SPORT XL FP', '225/40 R18 92Y Dunlop XL SPORT'],
    ])('%s', (_, ...names) => {
        expect(new Set(names.map(label)).size).toBe(names.length);
    });
});

describe('finding tires made in both sizes', () => {
    const size = (width, profile, diameter) => ({ width, profile, diameter });
    const front = size(245, 40, 19);
    const rear = size(275, 35, 19);
    const tires = [
        '245/40 R19 98Y Michelin PILOT SPORT 5 XL FP',
        '245/40 R19 98Y Michelin PRIMACY 5 XL',
        '245/40 R19 98T XL Nokian Hkpl R5 Frikt',
        '245/40 R19 98Y Continental SportCont7 XL EVc FP',
        '245/40 R19 98Y Continental SportCont7 XL MO1 EVc FP',
        '275/35 R19 100Y Continental SportCont7 XL EVc FP',
        '275/35 R19 100Y Michelin PILOT SPORT 5 XL FP',
        '275/35 R19 100T XL Nokian Hkpl R5 Frikt',
        '275/35 R19 100Y Michelin PILOT SPORT S 5 XL FP',
        '275/35 R20 102Y Michelin PRIMACY 5 XL',
    ].map(tire);
    const labels = (...sizes) => findTiresInBothSizes(tires, ...sizes).map(match => match.label);

    test('only models in both sizes, in alphabetical order', () => {
        expect(labels(front, rear)).toEqual(['Continental SPORTCONT7', 'Michelin PILOT SPORT 5', 'Nokian HKPL R5']);
    });
    test('every version of the tire is listed under its own size', () => {
        const [match] = findTiresInBothSizes(tires, front, rear);
        expect(match.tires1.map(t => t.full_name)).toEqual(['245/40 R19 98Y Continental SportCont7 XL EVc FP', '245/40 R19 98Y Continental SportCont7 XL MO1 EVc FP']);
        expect(match.tires2.map(t => t.full_name)).toEqual(['275/35 R19 100Y Continental SportCont7 XL EVc FP']);
    });
    test('the order of the sizes does not matter', () => {
        expect(labels(rear, front)).toEqual(labels(front, rear));
    });
    test('the sizes may have different diameters', () => {
        expect(labels(front, size(275, 35, 20))).toEqual(['Michelin PRIMACY 5']);
    });
    test('a size nobody makes gives nothing', () => {
        expect(labels(front, size(275, 35, 18))).toEqual([]);
    });
    test('a name without a model never matches anything', () => {
        const nameless = ['295/35 R19 YOKOHAMA 104Y XL', '265/35 R19 YOKOHAMA 98Y XL'].map(tire);
        expect(identifyTire(nameless[0].full_name)).toBeNull();
        expect(findTiresInBothSizes(nameless, size(295, 35, 19), size(265, 35, 19))).toEqual([]);
    });
});

describe('the page', () => {
    const NAMES = [
        '225/40 R18 92Y Continental PremCont7 XL EVc FP',
        '225/40 R18 92W Falken XL AS210 AllSeas',
        '225/40 R18 92Y Michelin PILOT SPORT 5 XL FP',
        '225/40 R18 92Y Pirelli P-ZERO XL * FP',
        '255/35 R18 94T Continental PremCont7 XL EVc FP',
        '255/35 R18 94W Falken XL AS210 AllSeas',
        '255/35 R18 94Y Michelin PILOT SPORT 5 XL FP',
        '255/35 R18 94Y Michelin PILOT SPORT 4 S XL FP',
    ];
    const openWithTwoSizes = async () => {
        const page = await openPage(NAMES);
        await page.click('2 däck');
        await page.type('Tire 1: Width (mm)', '225/40R18');
        await page.type('Tire 2: Width (mm)', '255/35 R18');
        return page;
    };

    test('starts with one size, and lists single tires', async () => {
        const page = await openPage(NAMES);
        expect(page.fields()).toEqual(['Width (mm)', 'Profile (%)', 'Diameter (inches)', 'Search Brand/Model']);
        expect(page.listed()).toHaveLength(6);
        expect(page.stats()).toBe('Showing 6 tires');
    });
    test('"2 däck" adds fields for a second size, and asks for both', async () => {
        const page = await openPage(NAMES);
        await page.click('2 däck');
        expect(page.fields()).toEqual([
            'Tire 1: Width (mm)', 'Tire 1: Profile (%)', 'Tire 1: Diameter (inches)', 'Search Brand/Model',
            'Tire 2: Width (mm)', 'Tire 2: Profile (%)', 'Tire 2: Diameter (inches)',
        ]);
        expect(page.message()).toBe('Enter two sizes');
        expect(page.listed()).toEqual([]);
    });
    test('a size typed before clicking "2 däck" is kept as tire 1', async () => {
        const page = await openPage(NAMES);
        await page.type('Width (mm)', '225/40R18');
        await page.click('2 däck');
        expect(page.value('Tire 1: Width (mm)')).toBe('225');
        expect(page.value('Tire 2: Width (mm)')).toBe('');
    });
    test('shows the tires made in both sizes, side by side', async () => {
        const page = await openWithTwoSizes();
        expect(page.pairs()).toEqual([
            ['Continental PREMCONT7', ['225/40 R18 92Y Continental PremCont7 XL EVc FP'], ['255/35 R18 94T Continental PremCont7 XL EVc FP']],
            ['Michelin PILOT SPORT 5', ['225/40 R18 92Y Michelin PILOT SPORT 5 XL FP'], ['255/35 R18 94Y Michelin PILOT SPORT 5 XL FP']],
        ]);
        expect(page.stats()).toBe('Showing 2 tires made in both sizes');
    });
    test('the second size can be typed field by field', async () => {
        const page = await openPage(NAMES);
        await page.click('2 däck');
        await page.type('Tire 1: Width (mm)', '225/40R18');
        await page.type('Tire 2: Width (mm)', '255');
        await page.type('Tire 2: Profile (%)', '35');
        expect(page.message()).toBe('Enter two sizes');
        await page.type('Tire 2: Diameter (inches)', '18');
        expect(page.pairs()).toHaveLength(2);
    });
    test('"Hide All Season" applies', async () => {
        const page = await openWithTwoSizes();
        await page.click('Hide All Season');
        expect(page.pairs().map(([name]) => name)).toEqual(['Continental PREMCONT7', 'Falken AS210', 'Michelin PILOT SPORT 5']);
    });
    test('the search applies', async () => {
        const page = await openWithTwoSizes();
        await page.type('Search Brand/Model', 'michelin');
        expect(page.pairs().map(([name]) => name)).toEqual(['Michelin PILOT SPORT 5']);
        await page.type('Search Brand/Model', 'pirelli');
        expect(page.message()).toBe('No tires found');
    });
    test('clicking a tire makes just that size a favorite, and clicking again removes it', async () => {
        const page = await openWithTwoSizes();
        await page.click('255/35 R18 94T Continental PremCont7 XL EVc FP');
        expect(page.favorites()).toEqual(['255/35 R18 94T Continental PremCont7 XL EVc FP']);
        await page.click('255/35 R18 94T Continental PremCont7 XL EVc FP');
        expect(page.favorites()).toEqual([]);
    });
    test('"Clear Filters" empties both sizes', async () => {
        const page = await openWithTwoSizes();
        await page.click('Clear Filters');
        expect(page.value('Tire 1: Width (mm)') + page.value('Tire 2: Width (mm)')).toBe('');
        expect(page.message()).toBe('Enter two sizes');
    });
    test('clicking "2 däck" again goes back to the list for tire 1', async () => {
        const page = await openWithTwoSizes();
        await page.click('2 däck');
        expect(page.pairs()).toEqual([]);
        expect(page.listed()).toEqual([
            '225/40 R18 92Y Continental PremCont7 XL EVc FP', '225/40 R18 92Y Michelin PILOT SPORT 5 XL FP', '225/40 R18 92Y Pirelli P-ZERO XL * FP',
        ]);
    });
});

describe('summer, winter and studded tires', () => {
    const SUMMER = '225/45 R17 94Y Michelin PILOT SPORT 5 XL FP';
    const FRICTION = '225/45 R17 94T XL Nokian Hkpl R5 Frikt';
    const STUDDED = '225/45 R17 94T XL Nokian Hkpl 10 Dubb';
    const ALL_SEASON = '225/45 R17 94W Michelin CC 2 XL FP AllSeas';
    const open = () => openPage([SUMMER, FRICTION, STUDDED, ALL_SEASON]);

    test('summer tires are shown at first', async () => {
        const page = await open();
        expect(page.season()).toBe('Sommardäck');
        expect(page.toggles()).toEqual({ 'Hide All Season': true, '2 däck': false });
        expect(page.listed()).toEqual([SUMMER]);
    });
    test('winter tires are shown instead, without studded ones', async () => {
        const page = await open();
        await page.click('Vinterdäck');
        expect(page.season()).toBe('Vinterdäck');
        expect(page.toggles()['Inkludera dubbdäck']).toBe(false);
        expect(page.listed()).toEqual([FRICTION]);
    });
    test('and back to summer tires', async () => {
        const page = await open();
        await page.click('Vinterdäck');
        await page.click('Sommardäck');
        expect(page.season()).toBe('Sommardäck');
        expect(page.listed()).toEqual([SUMMER]);
    });
    test('clicking the one that is chosen changes nothing', async () => {
        const page = await open();
        await page.click('Sommardäck');
        expect(page.listed()).toEqual([SUMMER]);
    });
    test('winter tires with studded ones included', async () => {
        const page = await open();
        await page.click('Vinterdäck');
        await page.click('Inkludera dubbdäck');
        expect(page.listed()).toEqual([FRICTION, STUDDED]);
        await page.click('Sommardäck');
        expect(Object.keys(page.toggles())).not.toContain('Inkludera dubbdäck');
        expect(page.listed()).toEqual([SUMMER]);
    });
    test('all-season tires follow their own toggle only', async () => {
        const page = await open();
        await page.click('Hide All Season');
        expect(page.listed()).toEqual([SUMMER, ALL_SEASON]);
        await page.click('Vinterdäck');
        expect(page.listed()).toEqual([FRICTION, ALL_SEASON]);
    });
    test('the season decides, also when the name does not mention it', async () => {
        const winter = tire('245/40 R19 98V Continental WintContTS860S XL EVc FP SSR', 'friction');
        const studded = tire('245/60 R18 MICHELIN 105T LATITUDE X-ICE NORTH 2+ dot-14', 'studded');
        const page = await openPage([winter, studded]);
        expect(page.listed()).toEqual([]);
        await page.click('Vinterdäck');
        expect(page.listed()).toEqual([winter.full_name]);
    });
    test('applies to tires made in both of two sizes too', async () => {
        const page = await openPage([SUMMER, FRICTION, STUDDED].flatMap(name => [name, name.replace('225/45', '255/40')]));
        await page.click('2 däck');
        await page.type('Tire 1: Width (mm)', '225/45R17');
        await page.type('Tire 2: Width (mm)', '255/40R17');
        const names = () => page.pairs().map(([name]) => name);
        expect(names()).toEqual(['Michelin PILOT SPORT 5']);
        await page.click('Vinterdäck');
        expect(names()).toEqual(['Nokian HKPL R5']);
        await page.click('Inkludera dubbdäck');
        expect(names()).toEqual(['Nokian HKPL 10 studded', 'Nokian HKPL R5']);
    });
});
