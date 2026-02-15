import * as THREE from 'three';
import { exteriorGroup, interactableGroup } from './scene.js';

// ── Materials ──
// Single dark grey tone — ethereal haunted silhouette

const darkGrey = new THREE.MeshStandardMaterial({ color: 0x0a0a0f, roughness: 0.95, side: THREE.DoubleSide });
const wallMat = darkGrey;
const trimMat = darkGrey;
const roofMat = darkGrey;
const darkMat = darkGrey;
const stepMat = darkGrey;
const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x88aacc,
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.25,
    transmission: 0.6,
    thickness: 0.1,
    ior: 1.5,
    side: THREE.DoubleSide,
});
const porchMat = darkGrey;
const columnMat = darkGrey;
const chimneyMat = darkGrey;
const treeTrunkMat = darkGrey;
const treeCanopyMat = darkGrey;
const shrubMat = darkGrey;

// ── Helpers ──

function box(w, h, d, mat) {
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function cylinder(rTop, rBot, h, segs, mat) {
    return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
}

function cone(r, h, segs, mat) {
    return new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), mat);
}

// ═══════════════════════════════════════════════════════════════
// MANSION GEOMETRY
// Facade: 28 units wide (x: -14 to +14)
// Front face at z = 0 in exteriorGroup space
// Rooms extend in -z (deeper into house)
// ═══════════════════════════════════════════════════════════════

// ── Building Shell ──

function buildHouseBody(group) {
    // Central block — taller (double-height foyer)
    const central = box(10, 10, 15, wallMat);
    central.position.set(0, 5, -7.5);
    group.add(central);

    // Left wing
    const leftWing = box(9, 7, 15, wallMat);
    leftWing.position.set(-9.5, 3.5, -7.5);
    group.add(leftWing);

    // Right wing
    const rightWing = box(9, 7, 15, wallMat);
    rightWing.position.set(9.5, 3.5, -7.5);
    group.add(rightWing);

    // Cornice / entablature across the top of the central block front
    const cornice = box(11, 0.3, 0.5, trimMat);
    cornice.position.set(0, 10.15, 0.25);
    group.add(cornice);

    // Dentil molding under the cornice — wider spacing
    for (let i = -4.5; i <= 4.5; i += 0.6) {
        const dentil = box(0.15, 0.12, 0.12, trimMat);
        dentil.position.set(i, 9.92, 0.35);
        group.add(dentil);
    }

    // Wing cornices
    const leftCornice = box(9.5, 0.2, 0.4, trimMat);
    leftCornice.position.set(-9.5, 7.1, 0.2);
    group.add(leftCornice);

    const rightCornice = box(9.5, 0.2, 0.4, trimMat);
    rightCornice.position.set(9.5, 7.1, 0.2);
    group.add(rightCornice);

    // Quoin stones on corners (vertical accent blocks)
    function addQuoins(x, zStart, zEnd, height) {
        for (let y = 0.3; y < height; y += 0.8) {
            const quoin = box(0.2, 0.35, 0.15, trimMat);
            quoin.position.set(x, y, zStart);
            group.add(quoin);
        }
    }
    addQuoins(-14, 0.1, 0, 7);
    addQuoins(14, 0.1, 0, 7);
    addQuoins(-5, 0.1, 0, 10);
    addQuoins(5, 0.1, 0, 10);
}

// ── Grand Portico ──
// 6 Ionic columns across the central section, supporting a pediment

function buildPortico(group) {
    const columnSpacing = 2.4;
    const startX = -4.8;
    const frontZ = 2.5; // Columns step forward from the facade
    const columnHeight = 8;

    for (let i = 0; i < 5; i++) {
        const x = startX + i * columnSpacing;
        const colGroup = new THREE.Group();

        // Base (plinth)
        const base = box(0.5, 0.2, 0.5, columnMat);
        base.position.y = 0.9;
        colGroup.add(base);

        // Column shaft — slight taper (entasis), low segment count for clean lines
        const shaft = cylinder(0.2, 0.25, columnHeight, 8, columnMat);
        shaft.position.y = 1.0 + columnHeight / 2;
        colGroup.add(shaft);

        // Capital — Ionic style (simplified)
        const capitalBlock = box(0.55, 0.18, 0.55, columnMat);
        capitalBlock.position.y = 1.0 + columnHeight + 0.09;
        colGroup.add(capitalBlock);

        colGroup.position.set(x, 0, frontZ);
        group.add(colGroup);
    }

    // Entablature (beam across the top of columns)
    const entablature = box(10, 0.35, 0.8, trimMat);
    entablature.position.set(0, 9.5, frontZ);
    group.add(entablature);

    // Pediment (triangular gable above the portico)
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-5.2, 0);
    pedShape.lineTo(0, 2.2);
    pedShape.lineTo(5.2, 0);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.2, bevelEnabled: false });
    const pediment = new THREE.Mesh(pedGeo, trimMat);
    pediment.position.set(0, 9.7, frontZ - 0.1);
    group.add(pediment);

    // Pediment molding (outline the triangle)
    const moldTop = box(5.6, 0.08, 0.25, trimMat);
    moldTop.position.set(-1.4, 10.8, frontZ);
    moldTop.rotation.z = Math.atan2(2.2, 5.2);
    group.add(moldTop);

    const moldTopR = box(5.6, 0.08, 0.25, trimMat);
    moldTopR.position.set(1.4, 10.8, frontZ);
    moldTopR.rotation.z = -Math.atan2(2.2, 5.2);
    group.add(moldTopR);
}

// ── Balcony (second floor, above portico) ──

function buildBalcony(group) {
    const balconyFloor = box(8, 0.12, 2, porchMat);
    balconyFloor.position.set(0, 4.5, 1.5);
    group.add(balconyFloor);

    // Balustrade
    const railTop = box(8, 0.06, 0.1, trimMat);
    railTop.position.set(0, 5.3, 2.5);
    group.add(railTop);

    const railBot = box(8, 0.06, 0.1, trimMat);
    railBot.position.set(0, 4.65, 2.5);
    group.add(railBot);

    // Balusters — wider spacing for cleaner sketch rendering
    for (let x = -3.6; x <= 3.6; x += 0.8) {
        const bal = cylinder(0.03, 0.035, 0.6, 4, trimMat);
        bal.position.set(x, 4.98, 2.5);
        group.add(bal);
    }
}

// ── Roof ──

function buildRoof(group) {
    // Central block — hipped roof
    const centralRoofShape = new THREE.Shape();
    centralRoofShape.moveTo(-5.5, 0);
    centralRoofShape.lineTo(0, 3.5);
    centralRoofShape.lineTo(5.5, 0);
    const centralRoofGeo = new THREE.ExtrudeGeometry(centralRoofShape, { depth: 15.5, bevelEnabled: false });
    const centralRoof = new THREE.Mesh(centralRoofGeo, roofMat);
    centralRoof.position.set(0, 10, -15.25);
    group.add(centralRoof);

    // Left wing roof
    const wingRoofShape = new THREE.Shape();
    wingRoofShape.moveTo(-5, 0);
    wingRoofShape.lineTo(0, 2.5);
    wingRoofShape.lineTo(5, 0);
    const leftRoofGeo = new THREE.ExtrudeGeometry(wingRoofShape, { depth: 15.5, bevelEnabled: false });
    const leftRoof = new THREE.Mesh(leftRoofGeo, roofMat);
    leftRoof.position.set(-9.5, 7, -15.25);
    group.add(leftRoof);

    // Right wing roof
    const rightRoof = new THREE.Mesh(leftRoofGeo, roofMat);
    rightRoof.position.set(9.5, 7, -15.25);
    group.add(rightRoof);

    // ── Cupola / Belvedere ──
    // Small windowed tower on the roof peak
    const cupolaBase = box(2.2, 0.2, 2.2, trimMat);
    cupolaBase.position.set(0, 13.5, -7.5);
    group.add(cupolaBase);

    const cupolaWalls = box(1.8, 2.0, 1.8, wallMat);
    cupolaWalls.position.set(0, 14.6, -7.5);
    group.add(cupolaWalls);

    // Cupola windows (4 sides)
    for (let r = 0; r < 4; r++) {
        const winG = new THREE.Group();
        const glass = box(0.6, 1.0, 0.04, glassMat);
        winG.add(glass);
        winG.add(box(0.7, 0.04, 0.06, trimMat).translateY(0.52));
        winG.add(box(0.7, 0.04, 0.06, trimMat).translateY(-0.52));
        winG.add(box(0.04, 1.08, 0.06, trimMat).translateX(-0.35));
        winG.add(box(0.04, 1.08, 0.06, trimMat).translateX(0.35));

        const angle = r * Math.PI / 2;
        const dist = 0.92;
        winG.position.set(
            Math.sin(angle) * dist,
            14.6,
            -7.5 + Math.cos(angle) * dist
        );
        winG.rotation.y = angle;
        group.add(winG);
    }

    // Cupola roof (pyramid)
    const cupolaRoof = cone(1.4, 1.2, 4, roofMat);
    cupolaRoof.position.set(0, 16.2, -7.5);
    group.add(cupolaRoof);

    // Finial
    const finial = cylinder(0.03, 0.03, 0.6, 6, trimMat);
    finial.position.set(0, 17.1, -7.5);
    group.add(finial);

    const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), trimMat);
    finialBall.position.set(0, 17.45, -7.5);
    group.add(finialBall);

    // ── Chimneys ──
    // One on each wing end
    const chimL = box(0.7, 4, 0.7, chimneyMat);
    chimL.position.set(-13, 9, -7.5);
    group.add(chimL);

    const chimLCap = box(0.9, 0.12, 0.9, darkMat);
    chimLCap.position.set(-13, 11, -7.5);
    group.add(chimLCap);

    const chimR = box(0.7, 4, 0.7, chimneyMat);
    chimR.position.set(13, 9, -7.5);
    group.add(chimR);

    const chimRCap = box(0.9, 0.12, 0.9, darkMat);
    chimRCap.position.set(13, 11, -7.5);
    group.add(chimRCap);

    // ── Dormers ──
    // Three dormers on the front slope of the central roof
    for (let i = -1; i <= 1; i++) {
        const dx = i * 2.8;
        const dormer = box(1.6, 1.4, 1.5, wallMat);
        dormer.position.set(dx, 11.8, -2);
        group.add(dormer);

        const dRoofShape = new THREE.Shape();
        dRoofShape.moveTo(-1, 0);
        dRoofShape.lineTo(0, 0.7);
        dRoofShape.lineTo(1, 0);
        const dRoofGeo = new THREE.ExtrudeGeometry(dRoofShape, { depth: 1.6, bevelEnabled: false });
        const dRoof = new THREE.Mesh(dRoofGeo, roofMat);
        dRoof.position.set(dx, 12.5, -2.8);
        group.add(dRoof);

        // Dormer window
        const dWin = box(0.7, 0.9, 0.04, glassMat);
        dWin.position.set(dx, 11.8, -1.24);
        group.add(dWin);
        // Window frame
        group.add(box(0.8, 0.04, 0.06, trimMat).translateX(dx).translateY(12.25).translateZ(-1.24));
        group.add(box(0.8, 0.04, 0.06, trimMat).translateX(dx).translateY(11.35).translateZ(-1.24));
    }
}

// ── Windows ──

function buildWindows(group) {
    // Standard window builder — faces along +z
    function makeWindow(x, y, z, w, h) {
        const g = new THREE.Group();
        // Glass
        g.add(box(w, h, 0.04, glassMat));
        // Frame
        g.add(box(w + 0.1, 0.05, 0.06, trimMat).translateY(h / 2 + 0.025));
        g.add(box(w + 0.1, 0.05, 0.06, trimMat).translateY(-h / 2 - 0.025));
        g.add(box(0.05, h + 0.1, 0.06, trimMat).translateX(-w / 2 - 0.025));
        g.add(box(0.05, h + 0.1, 0.06, trimMat).translateX(w / 2 + 0.025));
        // Crossbars (6 panes)
        g.add(box(w, 0.03, 0.05, trimMat));
        g.add(box(0.03, h, 0.05, trimMat));
        // Sill
        g.add(box(w + 0.2, 0.06, 0.12, trimMat).translateY(-h / 2 - 0.06));
        // Lintel
        g.add(box(w + 0.2, 0.08, 0.08, trimMat).translateY(h / 2 + 0.07));

        g.position.set(x, y, z);
        group.add(g);
    }

    // Side-facing window (faces along +x or -x)
    function makeSideWindow(x, y, z, w, h) {
        const g = new THREE.Group();
        g.add(box(0.04, h, w, glassMat));
        g.add(box(0.06, 0.05, w + 0.1, trimMat).translateY(h / 2 + 0.025));
        g.add(box(0.06, 0.05, w + 0.1, trimMat).translateY(-h / 2 - 0.025));
        g.add(box(0.06, h + 0.1, 0.05, trimMat).translateZ(-w / 2 - 0.025));
        g.add(box(0.06, h + 0.1, 0.05, trimMat).translateZ(w / 2 + 0.025));
        g.add(box(0.05, 0.03, w, trimMat));
        g.add(box(0.05, h, 0.03, trimMat));
        g.add(box(0.12, 0.06, w + 0.2, trimMat).translateY(-h / 2 - 0.06));
        g.position.set(x, y, z);
        group.add(g);
    }

    const frontZ = 0.08; // Just in front of front face

    // ── FRONT FACADE ──

    // Central block — ground floor (tall windows, 1840s proportion)
    makeWindow(-3, 2.5, frontZ, 1.0, 2.2);
    makeWindow(3, 2.5, frontZ, 1.0, 2.2);

    // Central block — upper floor
    makeWindow(-3, 6.5, frontZ, 0.9, 1.8);
    makeWindow(-1, 6.5, frontZ, 0.9, 1.8);
    makeWindow(1, 6.5, frontZ, 0.9, 1.8);
    makeWindow(3, 6.5, frontZ, 0.9, 1.8);

    // Left wing — ground floor
    makeWindow(-7.5, 2.5, frontZ, 1.0, 2.0);
    makeWindow(-10, 2.5, frontZ, 1.0, 2.0);
    makeWindow(-12.5, 2.5, frontZ, 1.0, 2.0);

    // Left wing — upper floor
    makeWindow(-7.5, 5.8, frontZ, 0.9, 1.6);
    makeWindow(-10, 5.8, frontZ, 0.9, 1.6);
    makeWindow(-12.5, 5.8, frontZ, 0.9, 1.6);

    // Right wing — ground floor
    makeWindow(7.5, 2.5, frontZ, 1.0, 2.0);
    makeWindow(10, 2.5, frontZ, 1.0, 2.0);
    makeWindow(12.5, 2.5, frontZ, 1.0, 2.0);

    // Right wing — upper floor
    makeWindow(7.5, 5.8, frontZ, 0.9, 1.6);
    makeWindow(10, 5.8, frontZ, 0.9, 1.6);
    makeWindow(12.5, 5.8, frontZ, 0.9, 1.6);

    // ── SIDE FACADES ──
    // Right side (x = 14.08)
    makeSideWindow(14.08, 2.5, -3, 1.0, 2.0);
    makeSideWindow(14.08, 2.5, -8, 1.0, 2.0);
    makeSideWindow(14.08, 2.5, -12, 1.0, 2.0);
    makeSideWindow(14.08, 5.8, -3, 0.9, 1.6);
    makeSideWindow(14.08, 5.8, -8, 0.9, 1.6);
    makeSideWindow(14.08, 5.8, -12, 0.9, 1.6);

    // Left side (x = -14.08)
    makeSideWindow(-14.08, 2.5, -3, 1.0, 2.0);
    makeSideWindow(-14.08, 2.5, -8, 1.0, 2.0);
    makeSideWindow(-14.08, 2.5, -12, 1.0, 2.0);
    makeSideWindow(-14.08, 5.8, -3, 0.9, 1.6);
    makeSideWindow(-14.08, 5.8, -8, 0.9, 1.6);
    makeSideWindow(-14.08, 5.8, -12, 0.9, 1.6);

    // Central block sides (x = +-5.08) — visible between wings
    makeSideWindow(5.08, 8.5, -3, 0.8, 1.4);
    makeSideWindow(5.08, 8.5, -8, 0.8, 1.4);
    makeSideWindow(-5.08, 8.5, -3, 0.8, 1.4);
    makeSideWindow(-5.08, 8.5, -8, 0.8, 1.4);
}

// ── Wraparound Porch ──

function buildPorch(group) {
    // Porch floor — extends across the full facade
    const porchFloor = box(30, 0.15, 4, porchMat);
    porchFloor.position.set(0, 0.75, 2);
    group.add(porchFloor);

    // Porch columns (smaller than portico columns) — sparse for clean rendering
    function porchColumn(x, z) {
        const g = new THREE.Group();
        const shaft = cylinder(0.06, 0.07, 2.6, 6, trimMat);
        shaft.position.y = 1.35;
        g.add(shaft);
        g.position.set(x, 0.82, z);
        group.add(g);
    }

    const porchFrontZ = 4;
    // Front porch columns — skip the portico area (center), wider spacing
    for (let x = -13; x <= -7; x += 3) {
        porchColumn(x, porchFrontZ);
    }
    for (let x = 7; x <= 13; x += 3) {
        porchColumn(x, porchFrontZ);
    }

    // Period-accurate railing — turned balusters with decorative profiles, newel posts
    function makeRailing(x1, x2, z) {
        const len = Math.abs(x2 - x1);
        const mx = (x1 + x2) / 2;

        // Top rail — wider, with a molded profile
        const topRail = box(len + 0.06, 0.06, 0.08, trimMat);
        topRail.position.set(mx, 1.68, z);
        group.add(topRail);

        // Bottom rail
        const botRail = box(len + 0.06, 0.04, 0.06, trimMat);
        botRail.position.set(mx, 0.95, z);
        group.add(botRail);

        // Turned balusters — closely spaced (~0.2 units apart)
        // Each baluster: narrow at top/bottom, wider bulge in the middle
        const spacing = 0.22;
        const count = Math.floor(len / spacing);
        for (let i = 0; i <= count; i++) {
            const bx = x1 + (len * i) / count;
            const g = new THREE.Group();

            // Top neck (thin)
            g.add(cylinder(0.015, 0.02, 0.15, 5, trimMat).translateY(0.6));
            // Upper bulge
            g.add(cylinder(0.02, 0.035, 0.12, 5, trimMat).translateY(0.47));
            // Middle shaft (main turned section)
            g.add(cylinder(0.035, 0.035, 0.25, 5, trimMat).translateY(0.32));
            // Lower bulge
            g.add(cylinder(0.035, 0.02, 0.12, 5, trimMat).translateY(0.14));
            // Bottom neck (thin)
            g.add(cylinder(0.02, 0.015, 0.15, 5, trimMat).translateY(0.02));

            g.position.set(bx, 0.97, z);
            group.add(g);
        }

        // Newel posts at each end — square, taller, with a cap
        for (const nx of [x1, x2]) {
            const newel = box(0.1, 0.85, 0.1, trimMat);
            newel.position.set(nx, 1.28, z);
            group.add(newel);

            // Newel cap (pyramid/ball top)
            const cap = new THREE.Mesh(
                new THREE.SphereGeometry(0.06, 6, 5),
                trimMat
            );
            cap.position.set(nx, 1.74, z);
            group.add(cap);
        }
    }

    // Left wing railing
    makeRailing(-14, -6, porchFrontZ);
    // Right wing railing (gap for steps)
    makeRailing(6, 14, porchFrontZ);
    // Center railing segments (gap for front door approach)
    makeRailing(-5, -1.5, porchFrontZ);
    makeRailing(1.5, 5, porchFrontZ);

    // Porch roof
    const porchRoof = box(30.5, 0.12, 4.5, roofMat);
    porchRoof.position.set(0, 3.6, 2);
    group.add(porchRoof);
}

// ── Front Door ──

export function buildFrontDoor(group) {
    // Static door frame
    const frameGroup = new THREE.Group();
    frameGroup.name = 'frontDoorFrame';

    // Frame sides + lintel
    frameGroup.add(box(0.1, 2.6, 0.2, darkMat).translateX(-0.75).translateY(1.3));
    frameGroup.add(box(0.1, 2.6, 0.2, darkMat).translateX(0.75).translateY(1.3));
    frameGroup.add(box(1.6, 0.1, 0.2, darkMat).translateY(2.6));

    // Sidelights (narrow windows beside the door)
    const sidelightL = box(0.2, 2.0, 0.04, glassMat);
    sidelightL.position.set(-0.9, 1.1, 0.06);
    frameGroup.add(sidelightL);

    const sidelightR = box(0.2, 2.0, 0.04, glassMat);
    sidelightR.position.set(0.9, 1.1, 0.06);
    frameGroup.add(sidelightR);

    // Transom (fanlight above door)
    const transom = box(1.4, 0.4, 0.04, glassMat);
    transom.position.set(0, 2.8, 0.06);
    frameGroup.add(transom);

    // Transom muntins (radial bars simplified as crossbars)
    frameGroup.add(box(1.3, 0.02, 0.05, trimMat).translateY(2.8).translateZ(0.06));
    frameGroup.add(box(0.02, 0.38, 0.05, trimMat).translateY(2.8).translateZ(0.06).translateX(-0.3));
    frameGroup.add(box(0.02, 0.38, 0.05, trimMat).translateY(2.8).translateZ(0.06).translateX(0.3));

    frameGroup.position.set(0, 0.82, 0.02);
    group.add(frameGroup);

    // Swinging door — pivot at left edge (hinge)
    const doorPivot = new THREE.Group();
    doorPivot.name = 'frontDoor';
    doorPivot.position.set(-0.65, 0.82, 0.02);

    // Double door panels offset from pivot
    const panelL = box(0.58, 2.4, 0.08, darkMat);
    panelL.position.set(0.32, 1.25, 0);
    doorPivot.add(panelL);

    const panelR = box(0.58, 2.4, 0.08, darkMat);
    panelR.position.set(0.95, 1.25, 0);
    doorPivot.add(panelR);

    // Door panels (raised rectangles for detail)
    for (const px of [0.32, 0.95]) {
        for (const py of [0.6, 1.5]) {
            const panel = box(0.4, 0.55, 0.02, trimMat);
            panel.position.set(px, py, 0.05);
            doorPivot.add(panel);
        }
    }

    // Door handle
    const handle = box(0.06, 0.16, 0.06, trimMat);
    handle.position.set(1.1, 1.2, 0.07);
    doorPivot.add(handle);

    group.add(doorPivot);
    return doorPivot;
}

// ── Front Steps ──

function buildFrontSteps(group) {
    // Grand front steps — wider than old version, centered
    for (let i = 0; i < 5; i++) {
        const step = box(3.2, 0.14, 0.5, stepMat);
        step.position.set(0, 0.08 + i * 0.15, 4.5 + (4 - i) * 0.5);
        group.add(step);
    }
}

// ── Ground Plane ──

function buildGround(group) {
    // Rolling grassy terrain — subdivided plane with gentle sine-wave hills
    const terrainSize = 200;
    const segments = 80;
    const groundGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
    const positions = groundGeo.attributes.position;

    // Displace vertices for rolling hills
    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i); // this is z in world space after rotation

        // Gentle rolling hills — multiple overlapping sine waves
        let height = 0;
        height += Math.sin(x * 0.08) * Math.cos(y * 0.06) * 1.2;
        height += Math.sin(x * 0.15 + 2.0) * Math.cos(y * 0.12 + 1.0) * 0.6;
        height += Math.sin(x * 0.25 + 5.0) * Math.cos(y * 0.2 + 3.0) * 0.3;

        // Flatten near the house (within ~20 units of center front)
        const distFromCenter = Math.sqrt(x * x + (y - 10) * (y - 10));
        const flattenFactor = Math.min(1, Math.max(0, (distFromCenter - 15) / 15));
        height *= flattenFactor;

        positions.setZ(i, height);
    }

    groundGeo.computeVertexNormals();

    const ground = new THREE.Mesh(
        groundGeo,
        new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 1.0, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    group.add(ground);

    // Main walkway — from front steps to sidewalk
    const walk = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 12),
        stepMat
    );
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(0, 0.005, 13);
    group.add(walk);

    // Sidewalk
    const sidewalk = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 1.8),
        stepMat
    );
    sidewalk.rotation.x = -Math.PI / 2;
    sidewalk.position.set(0, 0.005, 19);
    group.add(sidewalk);
}

// ── Old-Growth Trees ──
// 200+ year-old specimens — massive trunks, towering canopies, gnarled roots

function buildTrees(group) {
    function makeOldGrowthTree(x, z, scale) {
        const g = new THREE.Group();

        // Massive trunk — thick and irregular
        const trunkR = 0.5 * scale;
        const trunkH = 5 * scale;
        const trunk = cylinder(trunkR * 0.8, trunkR, trunkH, 8, treeTrunkMat);
        trunk.position.y = trunkH / 2;
        g.add(trunk);

        // Secondary trunk section (slight lean)
        const trunk2 = cylinder(trunkR * 0.6, trunkR * 0.8, trunkH * 0.6, 7, treeTrunkMat);
        trunk2.position.set(trunkR * 0.1, trunkH + trunkH * 0.3, -trunkR * 0.1);
        trunk2.rotation.z = 0.05;
        g.add(trunk2);

        // Gnarled exposed roots at base
        for (let r = 0; r < 5; r++) {
            const angle = (r / 5) * Math.PI * 2 + Math.random() * 0.5;
            const rootLen = (1.0 + Math.random() * 0.8) * scale;
            const root = cylinder(0.08 * scale, 0.15 * scale, rootLen, 5, treeTrunkMat);
            root.rotation.z = Math.PI / 2 - 0.3;
            root.rotation.y = angle;
            root.position.set(
                Math.cos(angle) * trunkR * 0.7,
                0.15 * scale,
                Math.sin(angle) * trunkR * 0.7
            );
            g.add(root);
        }

        // Sprawling canopy — 8-12 overlapping spheres
        const canopyY = trunkH * 1.3;
        const canopyR = 2.5 * scale;
        const blobPositions = [
            [0, canopyY, 0, canopyR],
            [-canopyR * 0.5, canopyY - 0.3, canopyR * 0.3, canopyR * 0.8],
            [canopyR * 0.4, canopyY + 0.2, -canopyR * 0.4, canopyR * 0.85],
            [0, canopyY + canopyR * 0.5, 0.1, canopyR * 0.7],
            [-canopyR * 0.3, canopyY + 0.4, -canopyR * 0.5, canopyR * 0.75],
            [canopyR * 0.5, canopyY - 0.2, canopyR * 0.4, canopyR * 0.65],
            [-canopyR * 0.6, canopyY + 0.6, 0.2, canopyR * 0.6],
            [canopyR * 0.2, canopyY + 0.8, -canopyR * 0.3, canopyR * 0.55],
            [0.3, canopyY - 0.5, canopyR * 0.6, canopyR * 0.7],
            [-canopyR * 0.4, canopyY + 0.1, canopyR * 0.5, canopyR * 0.5],
        ];
        for (const [ox, oy, oz, r] of blobPositions) {
            const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), treeCanopyMat);
            blob.position.set(ox, oy, oz);
            g.add(blob);
        }

        // Major branches visible through canopy
        for (let b = 0; b < 3; b++) {
            const bAngle = (b / 3) * Math.PI * 2 + 0.3;
            const branchLen = canopyR * 1.2;
            const branch = cylinder(0.06 * scale, 0.12 * scale, branchLen, 5, treeTrunkMat);
            branch.position.set(
                Math.cos(bAngle) * canopyR * 0.3,
                canopyY - canopyR * 0.3,
                Math.sin(bAngle) * canopyR * 0.3
            );
            branch.rotation.z = Math.PI / 3;
            branch.rotation.y = bAngle;
            g.add(branch);
        }

        g.position.set(x, 0, z);
        group.add(g);
    }

    // Trees positioned to frame the mansion like a painting
    // Well outside the facade (28 units wide), framing not blocking
    makeOldGrowthTree(-26, 16, 2.5);   // left foreground — massive sentinel
    makeOldGrowthTree(26, 14, 2.2);    // right foreground
    makeOldGrowthTree(-28, -8, 2.0);   // far left, behind wing
    makeOldGrowthTree(28, -6, 2.3);    // far right, behind wing
    makeOldGrowthTree(-16, -22, 1.8);  // deep behind left
    makeOldGrowthTree(18, -24, 2.0);   // deep behind right
}

// ── Forest Trees ──
// Dense woodland along the approach path — camera flies over these
// Smaller, varied trees scattered across the rolling hills

function buildForestTrees(group) {
    function makeForestTree(x, z, scale) {
        const g = new THREE.Group();

        // Trunk
        const trunkH = 3.5 * scale;
        const trunkR = 0.2 * scale;
        const trunk = cylinder(trunkR * 0.7, trunkR, trunkH, 6, treeTrunkMat);
        trunk.position.y = trunkH / 2;
        g.add(trunk);

        // Canopy — 3-5 overlapping spheres for organic shape
        const canopyY = trunkH * 0.85;
        const canopyR = 1.5 * scale;
        const blobCount = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < blobCount; i++) {
            const r = canopyR * (0.5 + Math.random() * 0.5);
            const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), treeCanopyMat);
            blob.position.set(
                (Math.random() - 0.5) * canopyR,
                canopyY + (Math.random() - 0.3) * canopyR * 0.6,
                (Math.random() - 0.5) * canopyR
            );
            g.add(blob);
        }

        g.position.set(x, 0, z);
        group.add(g);
    }

    // Seed-based pseudo-random for consistency across reloads
    let seed = 42;
    function seededRandom() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    }

    // Dense forest on both sides of the approach path (z=40 to z=85)
    // Pushed well behind the camera spin position (z=22) so trees never appear in front
    // Wide center corridor (|x| < 12) keeps the house view clear during rotation

    // Left side of path
    for (let z = 40; z <= 85; z += 4 + seededRandom() * 3) {
        for (let x = -50; x <= -12; x += 5 + seededRandom() * 4) {
            const px = x + (seededRandom() - 0.5) * 3;
            const pz = z + (seededRandom() - 0.5) * 2;
            const scale = 0.8 + seededRandom() * 1.2;
            makeForestTree(px, pz, scale);
        }
    }

    // Right side of path
    for (let z = 40; z <= 85; z += 4 + seededRandom() * 3) {
        for (let x = 12; x <= 50; x += 5 + seededRandom() * 4) {
            const px = x + (seededRandom() - 0.5) * 3;
            const pz = z + (seededRandom() - 0.5) * 2;
            const scale = 0.8 + seededRandom() * 1.2;
            makeForestTree(px, pz, scale);
        }
    }

    // Some trees in the center corridor but far back (z > 60)
    // Creates "emerging from woods" feeling
    for (let z = 60; z <= 85; z += 6 + seededRandom() * 4) {
        const px = -4 + seededRandom() * 8;
        const scale = 0.8 + seededRandom() * 0.8;
        makeForestTree(px, z, scale);
    }
}

// ── Shrubs / Foundation Plantings ──

function buildShrubs(group) {
    function makeShrub(x, z, sx, sz) {
        const shrub = new THREE.Mesh(
            new THREE.SphereGeometry(0.6, 6, 5),
            shrubMat
        );
        shrub.scale.set(sx, 0.7, sz);
        shrub.position.set(x, 0.35, z);
        group.add(shrub);
    }

    // Foundation plantings along the front of each wing
    for (let x = -13; x <= -7; x += 1.5) {
        makeShrub(x, 0.5, 1.0 + Math.random() * 0.3, 0.8);
    }
    for (let x = 7; x <= 13; x += 1.5) {
        makeShrub(x, 0.5, 1.0 + Math.random() * 0.3, 0.8);
    }

}

// ── Bay Window (right wing) ──

function buildBayWindow(group) {
    const bayG = new THREE.Group();
    const bw = 2.8, bd = 1.5, bh = 5;

    // Three faces
    bayG.add(box(bw * 0.6, bh, 0.1, wallMat).translateY(bh / 2).translateZ(bd));
    bayG.add(box(0.1, bh, bd, wallMat).translateY(bh / 2).translateX(-bw / 2));
    bayG.add(box(0.1, bh, bd, wallMat).translateY(bh / 2).translateX(bw / 2));

    // Bay windows
    function bayWin(bx, by, bz, rotY) {
        const wg = new THREE.Group();
        wg.add(box(0.7, 1.4, 0.04, glassMat));
        wg.add(box(0.8, 0.04, 0.05, trimMat).translateY(0.72));
        wg.add(box(0.8, 0.04, 0.05, trimMat).translateY(-0.72));
        wg.add(box(0.04, 1.48, 0.05, trimMat).translateX(-0.4));
        wg.add(box(0.04, 1.48, 0.05, trimMat).translateX(0.4));
        wg.add(box(0.7, 0.02, 0.04, trimMat));
        wg.add(box(0.02, 1.4, 0.04, trimMat));
        wg.position.set(bx, by, bz);
        wg.rotation.y = rotY;
        bayG.add(wg);
    }

    bayWin(0, 2.2, bd + 0.06, 0);
    bayWin(0, 4.5, bd + 0.06, 0);
    bayWin(-bw / 2 - 0.06, 2.2, bd / 2, Math.PI / 2);
    bayWin(bw / 2 + 0.06, 2.2, bd / 2, -Math.PI / 2);

    // Bay roof
    const bayRoofShape = new THREE.Shape();
    bayRoofShape.moveTo(-bw / 2 - 0.2, 0);
    bayRoofShape.lineTo(0, 0.8);
    bayRoofShape.lineTo(bw / 2 + 0.2, 0);
    const bayRoofGeo = new THREE.ExtrudeGeometry(bayRoofShape, { depth: bd + 0.2, bevelEnabled: false });
    const bayRoof = new THREE.Mesh(bayRoofGeo, roofMat);
    bayRoof.position.set(0, bh + 0.1, -0.1);
    bayG.add(bayRoof);

    // Position on the right wing front face
    bayG.position.set(10, 0, 0.08);
    group.add(bayG);
}

// ── Vines ──
// Climbing ivy/wisteria on the exterior walls — thin organic lines

function buildVines(group) {
    const vineMat = darkGrey;

    function makeVine(startX, startZ, wallFacing, height) {
        const g = new THREE.Group();
        const segments = 6 + Math.floor(Math.random() * 6);
        let cx = 0, cy = 0;

        for (let i = 0; i < segments; i++) {
            const segH = (height / segments) * (0.7 + Math.random() * 0.6);
            const segR = 0.015 + Math.random() * 0.01;
            const stem = new THREE.Mesh(
                new THREE.CylinderGeometry(segR * 0.8, segR, segH, 4),
                vineMat
            );
            stem.position.set(cx, cy + segH / 2, 0);
            g.add(stem);

            // Small leaves at some segments
            if (Math.random() > 0.4) {
                const leafSize = 0.06 + Math.random() * 0.08;
                const leaf = new THREE.Mesh(
                    new THREE.PlaneGeometry(leafSize, leafSize * 0.7),
                    vineMat
                );
                leaf.position.set(
                    cx + (Math.random() - 0.5) * 0.15,
                    cy + segH * 0.6,
                    0.03
                );
                leaf.rotation.z = (Math.random() - 0.5) * 0.8;
                g.add(leaf);
            }

            // Branching tendril
            if (Math.random() > 0.6 && i > 1) {
                const branchLen = 0.2 + Math.random() * 0.3;
                const branch = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.008, 0.012, branchLen, 3),
                    vineMat
                );
                const bDir = Math.random() > 0.5 ? 1 : -1;
                branch.rotation.z = bDir * (Math.PI / 4 + Math.random() * 0.3);
                branch.position.set(
                    cx + bDir * branchLen * 0.3,
                    cy + segH * 0.4,
                    0
                );
                g.add(branch);
            }

            cy += segH;
            cx += (Math.random() - 0.5) * 0.12; // slight wander
        }

        // Orient the vine group to face the wall
        if (wallFacing === 'z') {
            g.position.set(startX, 0, startZ);
        } else {
            g.rotation.y = Math.PI / 2;
            g.position.set(startX, 0, startZ);
        }
        group.add(g);
    }

    // Vines on the front face (z = 0.05)
    makeVine(-12, 0.08, 'z', 4 + Math.random() * 2);
    makeVine(-8, 0.08, 'z', 3 + Math.random() * 3);
    makeVine(9, 0.08, 'z', 5 + Math.random() * 2);
    makeVine(12, 0.08, 'z', 3 + Math.random() * 2);

    // Vines on the left side (x = -14)
    makeVine(-14.08, -3, 'x', 4 + Math.random() * 2);
    makeVine(-14.08, -9, 'x', 3 + Math.random() * 3);

    // Vines on the right side (x = 14)
    makeVine(14.08, -4, 'x', 5 + Math.random() * 2);
    makeVine(14.08, -11, 'x', 3 + Math.random() * 2);

    // Dense vine cluster on chimney
    makeVine(3.5, -15.08, 'z', 6 + Math.random() * 2);
    makeVine(2.5, -15.08, 'z', 4 + Math.random() * 2);
}

// ── Sunset Sun & Light Rays ──
// A glowing sun disc on the horizon behind the house, with volumetric light cones

function buildSunGlow(group) {
    // Large soft sun glow behind the house — visible through and above the roofline
    // Positioned low on the horizon, directly behind the house center
    // Hybrid fog approach: core punches through, outer layers blend with milky fog

    // Inner bright core — the sun itself, brightest point, punches through fog
    const coreGeo = new THREE.CircleGeometry(8, 48);
    const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffdd99,
        transparent: true,
        opacity: 1.0,
        fog: false,  // sun core visible through fog — anchor of brightness
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.set(0, 4, -32);
    group.add(core);

    // Middle glow — warm intense halo, also punches through
    const midGeo = new THREE.CircleGeometry(25, 48);
    const midMat = new THREE.MeshBasicMaterial({
        color: 0xffbb66,
        transparent: true,
        opacity: 0.5,
        fog: false,  // intense glow layer — visible through fog
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const mid = new THREE.Mesh(midGeo, midMat);
    mid.position.set(0, 5, -34);
    group.add(mid);

    // Outer diffuse glow — wide warm wash, blends into milky fog
    const outerGeo = new THREE.CircleGeometry(60, 48);
    const outerMat = new THREE.MeshBasicMaterial({
        color: 0xeebb77,
        transparent: true,
        opacity: 0.3,
        fog: true,  // softened by fog — natural transition
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.set(0, 7, -38);
    group.add(outer);

    // Extra-wide atmospheric wash — creamy milky transition into fog
    const atmosGeo = new THREE.CircleGeometry(90, 48);
    const atmosMat = new THREE.MeshBasicMaterial({
        color: 0xddcc99,
        transparent: true,
        opacity: 0.15,
        fog: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const atmos = new THREE.Mesh(atmosGeo, atmosMat);
    atmos.position.set(0, 8, -42);
    group.add(atmos);

    // Subtle light rays — soft, fog-diffused
    const rayMat = new THREE.MeshBasicMaterial({
        color: 0xeebb77,
        transparent: true,
        opacity: 0.1,
        fog: true,
        side: THREE.DoubleSide,
        depthWrite: false,
    });

    for (let i = 0; i < 5; i++) {
        const angle = ((i / 4) - 0.5) * 1.0;
        const rayWidth = 3 + Math.random() * 3;
        const rayHeight = 15 + Math.random() * 10;
        const rayGeo = new THREE.PlaneGeometry(rayWidth, rayHeight);

        const ray = new THREE.Mesh(rayGeo, rayMat);
        ray.position.set(
            Math.sin(angle) * 12,
            rayHeight * 0.35 + 3,
            -30 - Math.random() * 5
        );
        ray.rotation.z = -angle * 0.3;
        ray.rotation.y = angle * 0.1;
        group.add(ray);
    }
}

// ═══════════════════════════════════════════════════════════════
// BUILD EVERYTHING
// ═══════════════════════════════════════════════════════════════

export function buildExterior() {
    // Rotate the whole group for a 3/4 angled view
    exteriorGroup.rotation.y = Math.PI * 0.15;

    buildGround(exteriorGroup);
    buildHouseBody(exteriorGroup);
    buildBalcony(exteriorGroup);
    buildRoof(exteriorGroup);
    buildWindows(exteriorGroup);
    buildPorch(exteriorGroup);
    buildBayWindow(exteriorGroup);
    buildFrontSteps(exteriorGroup);
    buildTrees(exteriorGroup);
    buildForestTrees(exteriorGroup);
    buildShrubs(exteriorGroup);
    buildVines(exteriorGroup);
    buildSunGlow(exteriorGroup);

    const door = buildFrontDoor(exteriorGroup);

    console.log('Exterior built — 1840s mansion with portico, cupola, old-growth trees');

    return { door };
}
