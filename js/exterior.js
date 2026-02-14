import * as THREE from 'three';
import { exteriorGroup, interactableGroup, scene } from './scene.js';

// ── Materials ──
// All grayscale — the pencil shader does the rest

const wallMat = new THREE.MeshStandardMaterial({ color: 0xdedede, side: THREE.DoubleSide });
const trimMat = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, side: THREE.DoubleSide });
const roofMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, side: THREE.DoubleSide });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x666666, side: THREE.DoubleSide });
const stepMat = new THREE.MeshStandardMaterial({ color: 0xbbbbbb, side: THREE.DoubleSide });
const groundMat = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, side: THREE.DoubleSide });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x999999, transparent: true, opacity: 0.3 });
const porchFloorMat = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, side: THREE.DoubleSide });
const shinglMat = new THREE.MeshStandardMaterial({ color: 0xb5b5b5, side: THREE.DoubleSide });

// ── Helpers ──

function box(w, h, d, mat) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function cylinder(rTop, rBot, h, segs, mat) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function cone(r, h, segs, mat) {
    const geo = new THREE.ConeGeometry(r, h, segs);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

// ── Main House Body ──

function buildMainBody(group) {
    // Center section — main block
    const centerBody = box(8, 7, 10, wallMat);
    centerBody.position.set(0, 3.5, 0);
    group.add(centerBody);

    // Horizontal siding lines on front face (visual detail for pencil shader)
    for (let y = 0.4; y < 7; y += 0.35) {
        const line = box(8.02, 0.02, 0.04, darkMat);
        line.position.set(0, y, 5.02);
        group.add(line);
    }

    // Left wing
    const leftWing = box(5, 6.5, 8, wallMat);
    leftWing.position.set(-6.5, 3.25, -1);
    group.add(leftWing);

    // Right wing (with tower base)
    const rightWing = box(5, 6.5, 8, wallMat);
    rightWing.position.set(6.5, 3.25, -1);
    group.add(rightWing);

    // ── Prominent Bay Window (left side, multi-story) ──
    // Three-sided bay that projects forward — the defining feature from the sketch
    buildBayWindow(group, -5.5, 0, 5.01, 1.0);
}

function buildBayWindow(group, x, floorY, z, scale) {
    const bayGroup = new THREE.Group();
    const bayDepth = 1.8 * scale;
    const bayWidth = 3.0 * scale;
    const bayHeight = 6.2;  // Spans ground + upper floor

    // Bay base/foundation
    const bayBase = box(bayWidth + 0.3, 0.25, bayDepth + 0.2, stepMat);
    bayBase.position.set(0, 0.12, bayDepth / 2);
    bayGroup.add(bayBase);

    // Center face (front)
    const centerFace = box(bayWidth * 0.6, bayHeight, 0.12, wallMat);
    centerFace.position.set(0, bayHeight / 2, bayDepth);
    bayGroup.add(centerFace);

    // Left angled face
    const sideFace = box(0.12, bayHeight, bayDepth, wallMat);
    sideFace.position.set(-bayWidth / 2, bayHeight / 2, bayDepth / 2);
    bayGroup.add(sideFace);

    // Right angled face
    const sideFaceR = box(0.12, bayHeight, bayDepth, wallMat);
    sideFaceR.position.set(bayWidth / 2, bayHeight / 2, bayDepth / 2);
    bayGroup.add(sideFaceR);

    // Bay floor (each storey)
    const bayFloor1 = box(bayWidth, 0.1, bayDepth, porchFloorMat);
    bayFloor1.position.set(0, 0.25, bayDepth / 2);
    bayGroup.add(bayFloor1);

    const bayFloor2 = box(bayWidth, 0.1, bayDepth, porchFloorMat);
    bayFloor2.position.set(0, 3.4, bayDepth / 2);
    bayGroup.add(bayFloor2);

    // Windows on each face, two rows (ground + upper)
    const bayGlassMat = glassMat;
    const bayFrameMat = trimMat;
    const winH = 1.6;
    const winW = 0.8;

    function addBayWindow(wx, wy, wz, rotY) {
        const winGrp = new THREE.Group();

        // Glass
        const glass = box(winW, winH, 0.04, bayGlassMat);
        winGrp.add(glass);

        // Frame
        const ft = box(winW + 0.1, 0.05, 0.06, bayFrameMat);
        ft.position.y = winH / 2 + 0.025;
        winGrp.add(ft);
        const fb = box(winW + 0.1, 0.05, 0.06, bayFrameMat);
        fb.position.y = -winH / 2 - 0.025;
        winGrp.add(fb);
        const fl = box(0.05, winH + 0.1, 0.06, bayFrameMat);
        fl.position.x = -winW / 2 - 0.025;
        winGrp.add(fl);
        const fr = box(0.05, winH + 0.1, 0.06, bayFrameMat);
        fr.position.x = winW / 2 + 0.025;
        winGrp.add(fr);

        // Crossbars
        const ch = box(winW, 0.03, 0.05, bayFrameMat);
        winGrp.add(ch);
        const cv = box(0.03, winH, 0.05, bayFrameMat);
        winGrp.add(cv);

        // Sill
        const sill = box(winW + 0.15, 0.05, 0.1, bayFrameMat);
        sill.position.set(0, -winH / 2 - 0.06, 0.03);
        winGrp.add(sill);

        winGrp.position.set(wx, wy, wz);
        winGrp.rotation.y = rotY;
        bayGroup.add(winGrp);
    }

    // Ground floor windows (y = 1.8)
    addBayWindow(0, 1.8, bayDepth + 0.07, 0);         // center face
    addBayWindow(-bayWidth / 2 - 0.07, 1.8, bayDepth / 2, Math.PI / 2);  // left side
    addBayWindow(bayWidth / 2 + 0.07, 1.8, bayDepth / 2, -Math.PI / 2);  // right side

    // Upper floor windows (y = 5.0)
    addBayWindow(0, 5.0, bayDepth + 0.07, 0);
    addBayWindow(-bayWidth / 2 - 0.07, 5.0, bayDepth / 2, Math.PI / 2);
    addBayWindow(bayWidth / 2 + 0.07, 5.0, bayDepth / 2, -Math.PI / 2);

    // Bay roof — small hip
    const bayRoofShape = new THREE.Shape();
    bayRoofShape.moveTo(-bayWidth / 2 - 0.2, 0);
    bayRoofShape.lineTo(0, 1.0);
    bayRoofShape.lineTo(bayWidth / 2 + 0.2, 0);
    bayRoofShape.lineTo(-bayWidth / 2 - 0.2, 0);

    const bayRoofGeo = new THREE.ExtrudeGeometry(bayRoofShape, {
        depth: bayDepth + 0.3, bevelEnabled: false
    });
    const bayRoof = new THREE.Mesh(bayRoofGeo, roofMat);
    bayRoof.position.set(0, bayHeight + 0.2, -0.15);
    bayRoof.castShadow = true;
    bayGroup.add(bayRoof);

    // Decorative brackets under bay
    for (let bx = -bayWidth / 2 + 0.3; bx <= bayWidth / 2 - 0.3; bx += 0.8) {
        const bracket = box(0.08, 0.3, 0.15, trimMat);
        bracket.position.set(bx, 0.05, bayDepth + 0.05);
        bayGroup.add(bracket);
    }

    // Horizontal siding lines on bay faces
    for (let y = 0.5; y < bayHeight; y += 0.35) {
        const line = box(bayWidth * 0.6 + 0.02, 0.015, 0.03, darkMat);
        line.position.set(0, y, bayDepth + 0.07);
        bayGroup.add(line);
    }

    bayGroup.position.set(x, floorY, z);
    group.add(bayGroup);
    return bayGroup;
}

// ── Roofline: Multiple Gables + Tower ──

function buildRoof(group) {
    // Center main gable (front-facing)
    const centerGableShape = new THREE.Shape();
    centerGableShape.moveTo(-4.3, 0);
    centerGableShape.lineTo(0, 3.5);
    centerGableShape.lineTo(4.3, 0);
    centerGableShape.lineTo(-4.3, 0);

    const centerGableGeo = new THREE.ExtrudeGeometry(centerGableShape, {
        depth: 10.2, bevelEnabled: false
    });
    const centerGable = new THREE.Mesh(centerGableGeo, roofMat);
    centerGable.position.set(0, 7, -5.1);
    centerGable.castShadow = true;
    group.add(centerGable);

    // Decorative fish-scale shingle panel in center gable peak (front)
    const shinglePanel = box(4, 2, 0.08, shinglMat);
    shinglePanel.position.set(0, 8.2, 5.04);
    group.add(shinglePanel);

    // Small triangular pediment ornament at gable peak
    const peakOrnShape = new THREE.Shape();
    peakOrnShape.moveTo(-0.6, 0);
    peakOrnShape.lineTo(0, 0.5);
    peakOrnShape.lineTo(0.6, 0);
    peakOrnShape.lineTo(-0.6, 0);
    const peakOrnGeo = new THREE.ExtrudeGeometry(peakOrnShape, { depth: 0.1, bevelEnabled: false });
    const peakOrn = new THREE.Mesh(peakOrnGeo, trimMat);
    peakOrn.position.set(0, 9.5, 5.0);
    group.add(peakOrn);

    // Left wing hip roof
    const leftRoofShape = new THREE.Shape();
    leftRoofShape.moveTo(-2.8, 0);
    leftRoofShape.lineTo(0, 2.8);
    leftRoofShape.lineTo(2.8, 0);
    leftRoofShape.lineTo(-2.8, 0);

    const leftRoofGeo = new THREE.ExtrudeGeometry(leftRoofShape, {
        depth: 8.4, bevelEnabled: false
    });
    const leftRoof = new THREE.Mesh(leftRoofGeo, roofMat);
    leftRoof.position.set(-6.5, 6.5, -5.2);
    leftRoof.castShadow = true;
    group.add(leftRoof);

    // Right wing roof (lower, feeds into tower)
    const rightRoofShape = new THREE.Shape();
    rightRoofShape.moveTo(-2.8, 0);
    rightRoofShape.lineTo(0, 2.5);
    rightRoofShape.lineTo(2.8, 0);
    rightRoofShape.lineTo(-2.8, 0);

    const rightRoofGeo = new THREE.ExtrudeGeometry(rightRoofShape, {
        depth: 8.4, bevelEnabled: false
    });
    const rightRoof = new THREE.Mesh(rightRoofGeo, roofMat);
    rightRoof.position.set(6.5, 6.5, -5.2);
    rightRoof.castShadow = true;
    group.add(rightRoof);

    // ── Corner Tower (right side) ──
    const towerBase = cylinder(2.2, 2.2, 8.5, 8, wallMat);
    towerBase.position.set(9, 4.25, 5);
    group.add(towerBase);

    // Tower conical roof
    const towerRoof = cone(2.8, 3.5, 8, roofMat);
    towerRoof.position.set(9, 10.25, 5);
    group.add(towerRoof);

    // Tower finial
    const finial = cylinder(0.06, 0.06, 0.8, 6, darkMat);
    finial.position.set(9, 12.2, 5);
    group.add(finial);

    const finialBall = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 6),
        darkMat
    );
    finialBall.position.set(9, 12.7, 5);
    group.add(finialBall);

    // Tower windows (narrow arched)
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const wx = 9 + Math.cos(angle) * 2.22;
        const wz = 5 + Math.sin(angle) * 2.22;
        const win = box(0.5, 1.2, 0.06, glassMat);
        win.position.set(wx, 5.5, wz);
        win.lookAt(9, 5.5, 5);
        group.add(win);
    }

    // ── Dormer window (small, center upper) ──
    const dormerBody = box(1.6, 1.4, 1.5, wallMat);
    dormerBody.position.set(0, 9.2, 4.5);
    group.add(dormerBody);

    const dormerRoofShape = new THREE.Shape();
    dormerRoofShape.moveTo(-1, 0);
    dormerRoofShape.lineTo(0, 0.7);
    dormerRoofShape.lineTo(1, 0);
    dormerRoofShape.lineTo(-1, 0);
    const dormerRoofGeo = new THREE.ExtrudeGeometry(dormerRoofShape, {
        depth: 1.6, bevelEnabled: false
    });
    const dormerRoof = new THREE.Mesh(dormerRoofGeo, roofMat);
    dormerRoof.position.set(0, 9.9, 3.7);
    group.add(dormerRoof);

    // Dormer window glass
    const dormerWin = box(0.8, 0.9, 0.06, glassMat);
    dormerWin.position.set(0, 9.2, 5.26);
    group.add(dormerWin);

    // ── Chimney ──
    const chimney = box(0.7, 3, 0.7, new THREE.MeshStandardMaterial({ color: 0x999999 }));
    chimney.position.set(-3, 10, -1);
    chimney.castShadow = true;
    group.add(chimney);

    // Chimney cap
    const chimneyCapMat = new THREE.MeshStandardMaterial({ color: 0x886655 });
    const chimneyCap = box(0.9, 0.15, 0.9, chimneyCapMat);
    chimneyCap.position.set(-3, 11.55, -1);
    group.add(chimneyCap);
}

// ── Windows ──

function buildWindows(group) {
    const winFrameMat = trimMat;

    // Helper: creates a window with frame
    function makeWindow(x, y, z, w, h, hasShutters = true) {
        const winGroup = new THREE.Group();

        // Glass
        const glass = box(w, h, 0.04, glassMat);
        winGroup.add(glass);

        // Frame — four pieces
        const frameT = box(w + 0.12, 0.06, 0.08, winFrameMat);
        frameT.position.y = h / 2 + 0.03;
        winGroup.add(frameT);

        const frameB = box(w + 0.12, 0.06, 0.08, winFrameMat);
        frameB.position.y = -h / 2 - 0.03;
        winGroup.add(frameB);

        const frameL = box(0.06, h + 0.12, 0.08, winFrameMat);
        frameL.position.x = -w / 2 - 0.03;
        winGroup.add(frameL);

        const frameR = box(0.06, h + 0.12, 0.08, winFrameMat);
        frameR.position.x = w / 2 + 0.03;
        winGroup.add(frameR);

        // Crossbar (center horizontal)
        const crossH = box(w, 0.04, 0.06, winFrameMat);
        winGroup.add(crossH);

        // Crossbar (center vertical)
        const crossV = box(0.04, h, 0.06, winFrameMat);
        winGroup.add(crossV);

        // Decorative lintel above
        const lintel = box(w + 0.3, 0.1, 0.1, winFrameMat);
        lintel.position.y = h / 2 + 0.12;
        winGroup.add(lintel);

        // Sill below
        const sill = box(w + 0.2, 0.06, 0.12, winFrameMat);
        sill.position.set(0, -h / 2 - 0.08, 0.04);
        winGroup.add(sill);

        winGroup.position.set(x, y, z);
        group.add(winGroup);
        return winGroup;
    }

    // ── Front face windows (z = 5.02) ──
    // Ground floor — flanking the door
    makeWindow(-2.8, 3.2, 5.02, 1.2, 1.6);
    makeWindow(2.8, 3.2, 5.02, 1.2, 1.6);

    // Upper floor — front face
    makeWindow(-2.8, 5.8, 5.02, 1.0, 1.4);
    makeWindow(0, 5.8, 5.02, 1.0, 1.4);
    makeWindow(2.8, 5.8, 5.02, 1.0, 1.4);

    // Small attic window — diamond shaped accent
    const diamondShape = new THREE.Shape();
    diamondShape.moveTo(0, 0.35);
    diamondShape.lineTo(0.35, 0);
    diamondShape.lineTo(0, -0.35);
    diamondShape.lineTo(-0.35, 0);
    diamondShape.lineTo(0, 0.35);
    const diamondGeo = new THREE.ExtrudeGeometry(diamondShape, { depth: 0.06, bevelEnabled: false });
    const diamondWin = new THREE.Mesh(diamondGeo, glassMat);
    diamondWin.position.set(0, 8, 5.02);
    group.add(diamondWin);

    // Oval accent window (like in the reference photo)
    const ovalShape = new THREE.Shape();
    const ovalSegments = 24;
    for (let i = 0; i <= ovalSegments; i++) {
        const angle = (i / ovalSegments) * Math.PI * 2;
        ovalShape.lineTo(Math.cos(angle) * 0.4, Math.sin(angle) * 0.25);
    }
    const ovalGeo = new THREE.ExtrudeGeometry(ovalShape, { depth: 0.06, bevelEnabled: false });

    // Left oval
    const ovalL = new THREE.Mesh(ovalGeo, glassMat);
    ovalL.position.set(-5, 4.5, 5.02);
    group.add(ovalL);

    // Right oval (near tower)
    const ovalR = new THREE.Mesh(ovalGeo, glassMat);
    ovalR.position.set(5, 4.5, 5.02);
    group.add(ovalR);

    // Left wing windows
    makeWindow(-6.5, 3.2, 3.02, 1.0, 1.4);
    makeWindow(-8, 3.2, 3.02, 1.0, 1.4);
    makeWindow(-6.5, 5.5, 3.02, 0.9, 1.2);

    // Right wing windows
    makeWindow(6.5, 3.2, 3.02, 1.0, 1.4);
    makeWindow(5, 3.2, 3.02, 1.0, 1.4);
    makeWindow(6.5, 5.5, 3.02, 0.9, 1.2);
}

// ── Wrap-Around Porch ──

function buildPorch(group) {
    // Porch floor platform
    const porchFloor = box(18, 0.2, 4, porchFloorMat);
    porchFloor.position.set(0, 0.7, 7);
    porchFloor.receiveShadow = true;
    group.add(porchFloor);

    // Porch floor extension — wraps around left
    const porchLeft = box(4, 0.2, 6, porchFloorMat);
    porchLeft.position.set(-10, 0.7, 4);
    porchLeft.receiveShadow = true;
    group.add(porchLeft);

    // Porch floor extension — wraps around right (to tower)
    const porchRight = box(3, 0.2, 5, porchFloorMat);
    porchRight.position.set(10.5, 0.7, 5.5);
    porchRight.receiveShadow = true;
    group.add(porchRight);

    // ── Porch columns (turned balusters — approximated with stacked cylinders) ──
    function makePorchColumn(x, z) {
        const colGroup = new THREE.Group();

        // Base
        const base = box(0.25, 0.15, 0.25, trimMat);
        base.position.y = 0;
        colGroup.add(base);

        // Lower shaft
        const shaft1 = cylinder(0.08, 0.1, 1.5, 8, trimMat);
        shaft1.position.y = 0.85;
        colGroup.add(shaft1);

        // Decorative bulge
        const bulge = cylinder(0.13, 0.13, 0.25, 8, trimMat);
        bulge.position.y = 1.7;
        colGroup.add(bulge);

        // Upper shaft
        const shaft2 = cylinder(0.1, 0.08, 1.5, 8, trimMat);
        shaft2.position.y = 2.55;
        colGroup.add(shaft2);

        // Capital
        const capital = box(0.28, 0.12, 0.28, trimMat);
        capital.position.y = 3.35;
        colGroup.add(capital);

        colGroup.position.set(x, 0.8, z);
        group.add(colGroup);
    }

    // Front porch columns
    const frontZ = 9;
    for (let x = -8; x <= 8; x += 2) {
        makePorchColumn(x, frontZ);
    }

    // Left wrap columns
    for (let z = 7; z >= 1; z -= 2) {
        makePorchColumn(-12, z);
    }

    // Right wrap columns
    for (let z = 7; z >= 3; z -= 2) {
        makePorchColumn(12, z);
    }

    // ── Porch railing / balustrade ──
    function makeRailing(x1, z1, x2, z2) {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const length = Math.sqrt(dx * dx + dz * dz);
        const mx = (x1 + x2) / 2;
        const mz = (z1 + z2) / 2;
        const angle = Math.atan2(dz, dx);

        // Top rail
        const topRail = box(length, 0.05, 0.06, trimMat);
        topRail.position.set(mx, 1.7, mz);
        topRail.rotation.y = -angle;
        group.add(topRail);

        // Bottom rail
        const botRail = box(length, 0.05, 0.06, trimMat);
        botRail.position.set(mx, 1.0, mz);
        botRail.rotation.y = -angle;
        group.add(botRail);

        // Balusters
        const count = Math.floor(length / 0.3);
        for (let i = 0; i <= count; i++) {
            const t = i / count;
            const bx = x1 + dx * t;
            const bz = z1 + dz * t;
            const bal = cylinder(0.02, 0.02, 0.65, 4, trimMat);
            bal.position.set(bx, 1.35, bz);
            group.add(bal);
        }
    }

    // Front railing (with gap for steps)
    makeRailing(-8, frontZ, -1.5, frontZ);   // left of steps
    makeRailing(1.5, frontZ, 8, frontZ);     // right of steps

    // Left wrap railing
    makeRailing(-12, 7, -12, 1);

    // Right wrap railing
    makeRailing(12, 7, 12, 3);

    // ── Decorative spindle frieze (along porch roof edge) ──
    function makeSpindleFrieze(x1, z1, x2, z2) {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const length = Math.sqrt(dx * dx + dz * dz);
        const friezeY = 4.0;

        // Horizontal beam
        const beam = box(length, 0.08, 0.06, trimMat);
        const mx = (x1 + x2) / 2;
        const mz = (z1 + z2) / 2;
        beam.position.set(mx, friezeY, mz);
        beam.rotation.y = -Math.atan2(dz, dx);
        group.add(beam);

        // Scalloped arch shapes between columns
        const count = Math.floor(length / 0.2);
        for (let i = 0; i <= count; i++) {
            const t = i / count;
            const sx = x1 + dx * t;
            const sz = z1 + dz * t;
            const spindle = cylinder(0.015, 0.015, 0.3, 4, trimMat);
            spindle.position.set(sx, friezeY - 0.2, sz);
            group.add(spindle);
        }
    }

    makeSpindleFrieze(-8, frontZ, 8, frontZ);

    // ── Porch roof ──
    const porchRoof = box(18.5, 0.15, 4.5, roofMat);
    porchRoof.position.set(0, 4.2, 7);
    porchRoof.receiveShadow = true;
    group.add(porchRoof);

    // Left porch roof
    const porchRoofL = box(4.5, 0.15, 6.5, roofMat);
    porchRoofL.position.set(-10, 4.2, 4);
    group.add(porchRoofL);

    // Right porch roof
    const porchRoofR = box(3.5, 0.15, 5.5, roofMat);
    porchRoofR.position.set(10.5, 4.2, 5.5);
    group.add(porchRoofR);

    // ── Entry Pediment (triangular, over the front door) ──
    const pedimentShape = new THREE.Shape();
    pedimentShape.moveTo(-1.8, 0);
    pedimentShape.lineTo(0, 1.2);
    pedimentShape.lineTo(1.8, 0);
    pedimentShape.lineTo(-1.8, 0);

    const pedimentGeo = new THREE.ExtrudeGeometry(pedimentShape, {
        depth: 0.15, bevelEnabled: false
    });
    const pediment = new THREE.Mesh(pedimentGeo, trimMat);
    pediment.position.set(0, 4.2, 8.95);
    pediment.castShadow = true;
    group.add(pediment);

    // Decorative scroll/ornament inside pediment
    const scrollOrn = box(1.2, 0.5, 0.08, trimMat);
    scrollOrn.position.set(0, 4.6, 9.03);
    group.add(scrollOrn);

    // ── Bracket / Corbels under eaves ──
    function makeBracket(x, y, z) {
        const bracket = box(0.1, 0.3, 0.25, trimMat);
        bracket.position.set(x, y, z);
        group.add(bracket);
    }

    // Front eave brackets
    for (let x = -8; x <= 8; x += 1.2) {
        makeBracket(x, 6.9, 5.08);
    }
}

// ── Front Door ──

export function buildFrontDoor(group) {
    const doorGroup = new THREE.Group();
    doorGroup.name = 'frontDoor';

    // Door frame
    const frameL = box(0.12, 2.6, 0.2, darkMat);
    frameL.position.set(-0.65, 1.3, 0);
    doorGroup.add(frameL);

    const frameR = box(0.12, 2.6, 0.2, darkMat);
    frameR.position.set(0.65, 1.3, 0);
    doorGroup.add(frameR);

    const frameTop = box(1.42, 0.12, 0.2, darkMat);
    frameTop.position.set(0, 2.6, 0);
    doorGroup.add(frameTop);

    // Door panels (double door)
    const doorL = box(0.55, 2.4, 0.08, darkMat);
    doorL.position.set(-0.3, 1.25, 0);
    doorL.name = 'doorPanelLeft';
    doorGroup.add(doorL);

    const doorR = box(0.55, 2.4, 0.08, darkMat);
    doorR.position.set(0.3, 1.25, 0);
    doorR.name = 'doorPanelRight';
    doorGroup.add(doorR);

    // Fanlight transom above door (semicircular)
    const fanlightShape = new THREE.Shape();
    fanlightShape.absarc(0, 0, 0.6, 0, Math.PI, false);
    const fanlightGeo = new THREE.ExtrudeGeometry(fanlightShape, {
        depth: 0.06, bevelEnabled: false
    });
    const fanlight = new THREE.Mesh(fanlightGeo, glassMat);
    fanlight.position.set(0, 2.6, 0.04);
    doorGroup.add(fanlight);

    // Fanlight spokes
    for (let i = 0; i < 7; i++) {
        const angle = (i / 6) * Math.PI;
        const spoke = cylinder(0.01, 0.01, 0.6, 4, darkMat);
        spoke.position.set(0, 2.6, 0.04);
        spoke.rotation.z = angle;
        doorGroup.add(spoke);
    }

    doorGroup.position.set(0, 0.8, 5.02);

    // Add to interactable group for click detection
    interactableGroup.add(doorGroup);

    return doorGroup;
}

// ── Front Steps ──

function buildFrontSteps(group) {
    // Wide stone steps leading up to porch — 5 steps
    const stepWidth = 3;
    for (let i = 0; i < 5; i++) {
        const step = box(stepWidth, 0.15, 0.5, stepMat);
        step.position.set(0, 0.08 + i * 0.15, 9.5 + (4 - i) * 0.5);
        step.receiveShadow = true;
        group.add(step);

        // Slight width taper as steps go up
        // (Each step is slightly narrower — grand stone stairway feel)
    }

    // Side walls of steps
    const stepWallL = box(0.12, 0.8, 2.5, stepMat);
    stepWallL.position.set(-1.55, 0.4, 10.5);
    group.add(stepWallL);

    const stepWallR = box(0.12, 0.8, 2.5, stepMat);
    stepWallR.position.set(1.55, 0.4, 10.5);
    group.add(stepWallR);
}

// ── Ground & Walkway ──

function buildGround(group) {
    // Ground plane — very light so pencil shader barely touches it
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(60, 60),
        new THREE.MeshStandardMaterial({ color: 0xf8f8f8 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    group.add(ground);

    // Walkway leading to front steps
    const walkway = box(2, 0.04, 6, stepMat);
    walkway.position.set(0, 0.01, 12);
    walkway.receiveShadow = true;
    group.add(walkway);
}

// ── Eave Detail / Dentil Molding ──

function buildEaveDetails(group) {
    // Dentil molding along the roofline
    const dentilMat = trimMat;

    // Front face dentil row
    for (let x = -4; x <= 4; x += 0.25) {
        const dentil = box(0.1, 0.12, 0.08, dentilMat);
        dentil.position.set(x, 7.02, 5.06);
        group.add(dentil);
    }

    // Horizontal trim band under the eaves
    const trimBand = box(8.2, 0.08, 0.08, trimMat);
    trimBand.position.set(0, 6.95, 5.06);
    group.add(trimBand);

    // Second trim band slightly lower
    const trimBand2 = box(8.2, 0.06, 0.06, trimMat);
    trimBand2.position.set(0, 6.82, 5.06);
    group.add(trimBand2);
}

// ── Trees (flanking the house) ──

function buildTrees(group) {
    function makeTree(x, z, scale = 1) {
        const treeGroup = new THREE.Group();

        // Trunk
        const trunk = cylinder(0.15 * scale, 0.2 * scale, 3 * scale, 6,
            new THREE.MeshStandardMaterial({ color: 0x888888 }));
        trunk.position.y = 1.5 * scale;
        treeGroup.add(trunk);

        // Canopy (multiple spheres for organic shape)
        const canopyMat = new THREE.MeshStandardMaterial({ color: 0xbbbbbb });
        const offsets = [
            [0, 3.5, 0, 1.8],
            [-0.8, 3.2, 0.5, 1.3],
            [0.7, 3.3, -0.4, 1.4],
            [0, 4.2, 0.3, 1.2],
            [-0.5, 4.0, -0.5, 1.1],
        ];
        for (const [ox, oy, oz, r] of offsets) {
            const leaf = new THREE.Mesh(
                new THREE.SphereGeometry(r * scale, 6, 5),
                canopyMat
            );
            leaf.position.set(ox * scale, oy * scale, oz * scale);
            leaf.castShadow = true;
            treeGroup.add(leaf);
        }

        treeGroup.position.set(x, 0, z);
        group.add(treeGroup);
    }

    // Left tree
    makeTree(-13, 10, 1.2);
    // Right tree
    makeTree(13, 8, 1.0);
    // Background tree
    makeTree(-8, -3, 0.9);
    makeTree(11, -4, 1.1);
}

// ── Build Everything ──

export function buildExterior() {
    buildGround(exteriorGroup);
    buildMainBody(exteriorGroup);
    buildRoof(exteriorGroup);
    buildWindows(exteriorGroup);
    buildPorch(exteriorGroup);
    buildFrontSteps(exteriorGroup);
    buildEaveDetails(exteriorGroup);
    buildTrees(exteriorGroup);

    const door = buildFrontDoor(exteriorGroup);

    console.log('Exterior built — Victorian house with bay window, porch, tower');

    return { door };
}
