const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { xml2js } = require("xml-js");
const { generateOtxml } = require("../dist");
const { validateOtxml } = require("../dist/xsd");

const root = path.resolve(__dirname, "..");
const samplePath = path.join(root, "examples", "746-common-data.json");
const sample = () => JSON.parse(fs.readFileSync(samplePath, "utf8"));
const parse = (xml) => xml2js(xml, { compact: false }).elements[0];

function find(node, name) {
    if (node.name === name) return node;
    for (const child of node.elements || []) {
        const result = find(child, name);
        if (result) return result;
    }
}

function monopoleSample() {
    return {
        schemaVersion: "1.1-draft",
        source: { format: "IFC", fileName: "monopole.ifc" },
        units: {
            nodeCoordinates: { unit: "m" }, towerDimensions: { unit: "ft" },
            sectionDimensions: { unit: "in" }, poleDimensions: { unit: "unknown" },
        },
        coordinateSystem: { upAxis: "Y" },
        projectData: { projectId: "1", location: { latitudeDegrees: 44.1, longitudeDegrees: -72.9, altitudeMetres: 682 },
            sourceAttributes: { ComponentName: "ProjectData", SourceAppElementId: "ProjectData_1", Site_Lattitude: "44.1" } },
        towerInformation: { id: "tower", name: "Pole & Tower", type: "Monopole", height: 98.68, bearingAngleDegrees: 0,
            topFaceWidth: 2.33, topFaceDepth: 2.33, bottomFaceWidth: 3.9, bottomFaceDepth: 3.9,
            orientation: "OpenTower", otxmlAngle: 0, sourceAttributes: { ComponentName: "TowerInformation", OTXMLAngle: "0" },
            memberGroups: [{ id: "radcenters", type: "RadCenters", label: "RadCenters", members: [], memberGroups: [
                { id: "rad1", type: "RadCenter", label: "Elev", members: [],
                    sourceAttributes: { Elevation: "94.55", Operator: "-", SourceAppElementId: "Elevation:94.55" } },
            ] }] },
        poles: [{ id: "1", label: "Pole 1", sourceIfcId: "3081", parentIfcId: "262", sourceElementId: "IFC_pole",
            members: ["3081"], sectionLength: 98.68, topElevation: 98.68, bottomElevation: 0,
            topFlatDiameter: 2.33, bottomFlatDiameter: 3.9, topTipDiameter: 2.35, bottomTipDiameter: 3.92,
            thickness: 0.02, sectionType: "Tapered", topFlatWidth: 0, bottomFlatWidth: 0, sectionProfile: "TT508" }],
        nodes: [{ id: "1", x: -0.126, y: 30.07, z: -0.0105 }, { id: "2", x: 0, y: 0, z: 0 }],
        members: [{ id: "3081", sourceKind: "pole", label: "Pole 1", sourceElementId: "IFC_pole", startNodeId: "1", endNodeId: "2" }],
        sections: [], materials: [],
    };
}

function mountSample(monopole = false) {
    const data = monopole ? monopoleSample() : sample();
    data.schemaVersion = "1.1-draft";
    data.units.mountDimensions = { unit: "unknown" };
    if (!monopole) data.towerInformation.memberGroups = [{
        id: "rad1", type: "RadCenter", label: "Rad", members: [],
        sourceAttributes: { Elevation: "94.55", Operator: "operator" },
    }];
    const shared = data.nodes[0].id;
    data.nodes.push({ id: "mount-node", x: 1.25, y: 2.5, z: -3 });
    data.mounts = [
        { id: "mount1", label: "Platform", sourceIfcId: "100", radCenterIfcId: "rad1",
            name: "Platform 1", type: "LowProfilePlatform", elevation: 94.5, manufacturer: "maker",
            modelName: "model", location: "FaceA", azimuth: 30, absoluteAzimuth: 40, height: 2, width: 3,
            standoff: 4, weight: 5, classification: "class", numberOfFaces: 3, faceRotation: 10,
            operator: "carrier", sourceElementId: "mount-source", members: ["mount-member-1"],
            propertySets: [{ name: "source", properties: [{ name: "p", type: "IFCPROPERTYSINGLEVALUE", value: "v" }] }] },
        { id: "mount2", label: "T-arm", sourceIfcId: "200", type: "T-Arm", members: ["mount-member-2"] },
    ];
    data.members.push(
        { id: "mount-member-1", sourceKind: "mount", label: "M1", startNodeId: shared, endNodeId: "mount-node",
            betaAngleDegrees: 0, memberType: "Redundant", typeOfMember: "Brace", windDescription: "wind",
            sectionName: "FB", sectionProfile: "FlatBar", materialName: "A36", sourceElementId: "member-source" },
        { id: "mount-member-2", sourceKind: "mount", label: "M2", startNodeId: "mount-node", endNodeId: shared },
    );
    if (monopole) data.sections.push({ id: "mount-section", shape: "HollowCircle", dimensions: { Radius: 1 } });
    data.members[data.members.length - 1].sectionId = monopole ? "mount-section" : data.sections[0].id;
    return data;
}

function pipeSample(monopole = false) {
    const data = mountSample(monopole);
    if (monopole) data.sections.push({ id: "1", shape: "HollowCircleProfile", dimensions: { Radius: 1.1875, WallThickness: 0.154 } });
    data.nodes.push({ id: "pipe-node", x: 2, y: 3, z: 4 });
    data.mountPipes = [
        { id: "4", label: "Pipe2STD", sourceIfcId: "400", mountId: "mount1", name: "MountPipe_4",
            outerDiameter: 2.375, innerDiameter: 2.067, thickness: 0.154, height: 96.36,
            type: "", antennaRefId: "", sourceElementId: "pipe-property-source", yaw: 10, members: ["pipe-member-1"] },
        { id: "5", label: "Pipe2STD", sourceIfcId: "500", mountId: "mount1", members: ["pipe-member-2"] },
    ];
    data.members.push(
        { id: "pipe-member-1", sourceKind: "mountPipe", label: "Pipe", startNodeId: "mount-node",
            endNodeId: "pipe-node", sourceElementId: "pipe-source" },
        { id: "pipe-member-2", sourceKind: "mountPipe", label: "Pipe", startNodeId: "pipe-node",
            endNodeId: data.nodes[0].id, sectionId: data.members.at(-1).sectionId },
    );
    return data;
}

test("generates mounts-only partial SST without inventing panels or sections", () => {
    const data = mountSample();
    const mountMembers = new Set(data.mounts.flatMap((mount) => mount.members));
    data.members = data.members.filter((member) => mountMembers.has(member.id));
    data.panels = [];
    data.sections = [];
    data.materials = [];
    data.towerInformation.partialExport = true;
    delete data.members[1].sectionId;
    const before = JSON.stringify(data);
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    assert.equal(JSON.stringify(data), before);
    assert.equal(find(tree, "TowerInformation").attributes.NoofPanel, "0");
    assert.equal(find(tree, "TowerInformation").attributes.SourcePanelCount, String(data.towerInformation.declaredPanelCount));
    assert.equal(find(tree, "TowerInformation").attributes.PartialExport, "True");
    assert.equal((find(tree, "PanelProperties").elements || []).length, 0);
    assert.equal(find(tree, "Panel"), undefined);
    assert.equal((find(tree, "Sections").elements || []).length, 0);
    assert.equal(find(tree, "MountProperties").elements.length, 2);
    const members = find(tree, "Mounts").elements.flatMap((mount) => mount.elements || []);
    assert.equal(members.length, 2);
    assert(members.every((member) => member.attributes.SectionID === undefined));
    assert(result.warnings.some((warning) => warning.includes("2 mount members have no SectionID")));
    assert(result.warnings.some((warning) => warning.includes("contains 0")));
    delete data.towerInformation.partialExport;
    assert.throws(() => generateOtxml(data), /Panel count is empty/);
});

for (const monopole of [false, true]) test(`generates ${monopole ? "monopole" : "SST"} mount pipes using shared nodes`, () => {
    const data = pipeSample(monopole);
    const before = JSON.stringify(data);
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    assert.equal(JSON.stringify(data), before);
    const properties = find(tree, "MountPipesProperties").elements;
    assert.deepEqual(properties[0].attributes, {
        ID: "4", Label: "Pipe2STD", ComponentName: "MountPipe", MountRefId: "mount1",
        Name: "MountPipe_4", Type: "", AntennaRefId: "", SourceAppElementId: "pipe-property-source",
        Height: "96.36", OuterDia: "2.375", InnerDia: "2.067", Thickness: "0.154",
    });
    const mounts = find(tree, "MountPipes").elements;
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].attributes.ID, "mount1");
    assert.deepEqual(mounts[0].elements[0].attributes, {
        ID: "pipe-member-1", RefID: "4", MountPipePropertyID: "4",
        StartNodeID: "mount-node", EndNodeID: "pipe-node", Label: "Pipe", SectionID: "1", SourceAppElementId: "pipe-source",
    });
    assert.equal(mounts[0].elements[1].attributes.SectionID, data.members.at(-1).sectionId);
    assert.equal(find(tree, "MountNodes").elements.filter((node) => node.attributes.ID === "pipe-node").length, 1);
    assert(find(tree, "Nodes").elements.some((node) => node.attributes.ID === "pipe-node"));
    assert(result.warnings.some((warning) => warning.includes('default SectionID="1" for 1 mount pipe')));
    assert(result.warnings.some((warning) => warning.includes("units are unconfirmed")));
    assert(result.warnings.some((warning) => warning.includes("orientation")));
    assert(!result.warnings.some((warning) => warning.includes("members with no section assignment; these are not recovered sections")));
    if (monopole) assert.deepEqual(tree.elements.map((entry) => entry.name),
        ["ProjectData", "TowerInformation", "Nodes", "PoleProperties", "Pole", "RadCenterProperties",
            "MountProperties", "Mounts", "MountNodes", "MountPipesProperties", "MountPipes", "Sections"]);
});

test("validates mount pipe ownership, nodes and properties", () => {
    const cases = [
        [(d) => { d.schemaVersion = "1.0-draft"; delete d.mounts; }, /MountPipes require/],
        [(d) => { d.mountPipes[1].id = d.mountPipes[0].id; }, /Duplicate mountPipes ID/],
        [(d) => { d.mountPipes[0].mountId = "missing"; }, /missing mount/],
        [(d) => { d.mountPipes[0].members = []; }, /at least one mount pipe member/],
        [(d) => { d.mountPipes[0].members = ["missing"]; }, /Missing referenced member/],
        [(d) => { d.mountPipes[1].members.push("pipe-member-1"); }, /Duplicate member reference/],
        [(d) => { d.mountPipes[0].members.push("mount-member-1"); }, /sourceKind does not match|Duplicate member reference/],
        [(d) => { d.members.at(-2).endNodeId = "missing"; }, /missing node/],
        [(d) => { d.members.at(-2).endNodeId = d.members.at(-2).startNodeId; }, /identical mount pipe endpoints/],
        [(d) => { d.members.at(-2).sectionId = "missing"; }, /missing section/],
        [(d) => { d.sections = d.sections.filter((section) => section.id !== "1"); }, /default section 1 is not defined|missing section/],
        [(d) => { d.mountPipes[0].outerDiameter = Infinity; }, /outerDiameter must be a finite number/],
        [(d) => { d.nodes.at(-1).x = NaN; }, /x must be a finite number/],
    ];
    for (const [mutate, error] of cases) {
        const data = pipeSample();
        mutate(data);
        assert.throws(() => generateOtxml(data), error);
    }
    const data = pipeSample(true);
    data.sections = data.sections.filter((section) => section.id !== "1");
    assert.throws(() => generateOtxml(data), /default section 1 is not defined/);
});

for (const monopole of [false, true]) test(`generates ${monopole ? "monopole" : "SST"} mount properties, members and shared nodes`, () => {
    const data = mountSample(monopole);
    const before = JSON.stringify(data);
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    assert.equal(JSON.stringify(data), before);
    const properties = find(tree, "MountProperties").elements;
    assert.equal(properties.length, 2);
    assert.deepEqual(properties[0].attributes, {
        ID: "mount1", Label: "Platform", ComponentName: "Mount", Name: "Platform 1", Type: "LowProfilePlatform",
        Elevation: "94.5", Manufacturer: "maker", ModelName: "model", Location: "FaceA", Azimuth: "30",
        AbsoluteAzimuth: "40", Height: "2", Width: "3", Standoff: "4", Weight: "5", Classification: "class",
        NumberOfFaces: "3", FaceRotation: "10", Operator: "carrier", SourceAppElementId: "mount-source", RadCenterID: "rad1",
    });
    assert.equal(properties[1].attributes.Type, "T-Arm");
    const mounts = find(tree, "Mounts").elements;
    assert.deepEqual(mounts[0].elements[0].attributes, {
        ID: "mount-member-1", RefID: "mount1", MountPropertyID: "mount1", StartNodeID: data.nodes[0].id,
        EndNodeID: "mount-node", Label: "M1", betaAngle: "0", Type: "Redundant", TypeOfMember: "Brace",
        WindDescription: "wind", SectionName: "FB", MaterialName: "A36", SourceAppElementId: "member-source",
    });
    assert.equal(mounts[1].elements[0].attributes.SectionID, data.members[data.members.length - 1].sectionId);
    assert.equal(mounts[1].elements[0].attributes.betaAngle, undefined);
    const mountNodes = find(tree, "MountNodes").elements;
    assert.deepEqual(mountNodes.map((node) => node.attributes.ID), [data.nodes[0].id, "mount-node"]);
    assert.deepEqual(mountNodes[1].attributes, { ID: "mount-node", X: "1.25", Y: "2.5", Z: "-3" });
    assert(find(tree, "Nodes").elements.some((node) => node.attributes.ID === data.nodes[0].id));
    assert(result.warnings.some((warning) => warning.includes("1 mount members have no SectionID") && warning.includes("connector")));
    assert(result.warnings.some((warning) => warning.includes("Mount dimension units are unknown")));
    if (!monopole) assert(!result.warnings.some((warning) => warning.includes("default SectionID")));
    if (monopole) assert.deepEqual(tree.elements.map((entry) => entry.name),
        ["ProjectData", "TowerInformation", "Nodes", "PoleProperties", "Pole", "RadCenterProperties",
            "MountProperties", "Mounts", "MountNodes", "Sections"]);
    delete data.mounts[0].propertySets;
    assert.equal(generateOtxml(data).xml, result.xml);
});

test("validates mount identifiers, ownership, nodes, numeric values and section references", () => {
    const cases = [
        [(d) => { d.mounts[1].id = d.mounts[0].id; }, /Duplicate mounts ID/],
        [(d) => { d.mounts[1].members.push("mount-member-1"); }, /Duplicate member reference/],
        [(d) => { d.mounts[0].members = ["missing"]; }, /Missing referenced member/],
        [(d) => { d.members.at(-2).endNodeId = "missing"; }, /missing node/],
        [(d) => { d.members.at(-2).endNodeId = d.members.at(-2).startNodeId; }, /identical mount endpoints/],
        [(d) => { d.members.at(-2).sectionId = "missing"; }, /missing section/],
        [(d) => { d.members.at(-2).sourceKind = "pole"; }, /sourceKind does not match/],
        [(d) => { d.members.at(-2).betaAngleDegrees = NaN; }, /betaAngleDegrees must be a finite number/],
        [(d) => { d.mounts[0].height = Infinity; }, /height must be a finite number/],
        [(d) => { d.nodes.at(-1).x = NaN; }, /x must be a finite number/],
        [(d) => { d.units.mountDimensions.unit = "m"; }, /unit conversion/],
        [(d) => { d.mounts[0].members = []; }, /sourceKind does not match|not referenced/],
        [(d) => { d.mounts[0].members.push(d.panels[0].legs[0].members[0]); }, /Duplicate member reference/],
    ];
    for (const [mutate, error] of cases) {
        const data = mountSample();
        mutate(data);
        assert.throws(() => generateOtxml(data), error);
    }
});

test("omits dangling mount rad center IDs with a warning", () => {
    const data = mountSample();
    delete data.towerInformation.memberGroups[0].sourceAttributes.Elevation;
    const result = generateOtxml(data);
    assert.equal(find(parse(result.xml), "MountProperty").attributes.RadCenterID, undefined);
    assert(result.warnings.some((warning) => warning.includes("RadCenterID was omitted")));
});

for (const owner of ["mount", "pole"]) test(`preserves mount nodes shared with disabled ${owner} supports`, () => {
    const data = mountSample(true);
    const group = { id: "support", type: "Support", label: "Support", members: ["support-member"] };
    (owner === "mount" ? data.mounts[0] : data.poles[0]).memberGroups = [group];
    data.nodes.push({ id: "support-only", x: 0, y: 0, z: 0 });
    data.members.push({ id: "support-member", startNodeId: "mount-node", endNodeId: "support-only", label: "Support" });
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    const nodes = find(tree, "Nodes").elements.map((entry) => entry.attributes.ID);
    assert(nodes.includes("mount-node"));
    assert(!nodes.includes("support-only"));
    assert(find(tree, "MountNodes").elements.some((node) => node.attributes.ID === "mount-node"));
    assert(result.warnings.some((warning) => warning.includes("Ignored 1 support members")));
});

test("generates monopole properties, shared pole members and rad centers under the monopole XSD", () => {
    const data = monopoleSample();
    const before = JSON.stringify(data);
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    assert.equal(JSON.stringify(data), before);
    assert.deepEqual(tree.elements.map((entry) => entry.name),
        ["ProjectData", "TowerInformation", "Nodes", "PoleProperties", "Pole", "RadCenterProperties"]);
    assert.deepEqual(find(tree, "PhysicalMember").attributes,
        { PolePropertyID: "1", ID: "3081", StartNodeID: "1", EndNodeID: "2", Label: "Pole 1" });
    assert.equal(find(tree, "PoleProperty").attributes.Thickness, "0.02");
    assert.equal(find(tree, "PoleProperty").attributes.PolesectionType, "Tapered");
    assert.equal(find(tree, "RadCenterProperty").attributes.Elevation, "94.55");
    assert.equal(find(tree, "TowerInformation").attributes.TowerName, "Pole & Tower");
    assert.equal(find(tree, "Panel"), undefined);
    assert.equal(find(tree, "Sections"), undefined);
    assert(result.warnings.some((warning) => warning.includes("units are unknown")));
    assert(result.warnings.some((warning) => warning.includes("SectionID was omitted")));
    assert(result.warnings.some((warning) => warning.includes("Orientation")));
    assert.throws(() => validateOtxml(result.xml), /XSD validation failed/);
    validateOtxml(result.xml, "python", "monopole");
});

test("validates monopole pole, node, section, and member references", () => {
    const cases = [
        [(d) => { delete d.poles[0].members; }, /poles\[0\]\.members/],
        [(d) => { d.poles[0].members = ["missing"]; }, /Missing referenced member/],
        [(d) => { d.poles.push({ ...d.poles[0] }); }, /Duplicate poles ID|Duplicate member reference/],
        [(d) => { d.members[0].endNodeId = "missing"; }, /missing node/],
        [(d) => { d.members[0].endNodeId = "1"; }, /identical pole endpoints/],
        [(d) => { d.members[0].sectionId = "missing"; }, /missing section/],
        [(d) => { d.poles[0].thickness = "bad"; }, /thickness must be a finite number/],
        [(d) => { d.panels = [{}]; }, /cannot contain panels/],
        [(d) => { d.units.poleDimensions.unit = "m"; }, /unit conversion/],
        [(d) => { d.sections.push({ id: "1", shape: "LShape", dimensions: {}, contour: [{ polygonId: "1", x: 0, y: 0, z: 0 }] }); }, /cannot be represented/],
    ];
    for (const [mutate, error] of cases) {
        const data = monopoleSample();
        mutate(data);
        assert.throws(() => generateOtxml(data), error);
    }
});

test("writes multiple poles and explicit section references without inventing sections", () => {
    const data = monopoleSample();
    data.sections.push({ id: "section", shape: "HollowCircle", dimensions: { Radius: 1 } });
    data.members[0].sectionId = "section";
    data.poles.push({ ...data.poles[0], id: "2", label: "Pole 2", members: ["member2"] });
    data.members.push({ id: "member2", label: "Pole 2", startNodeId: "2", endNodeId: "1", betaAngleDegrees: 12 });
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    const poles = tree.elements.filter((entry) => entry.name === "Pole");
    assert.equal(poles.length, 2);
    assert.equal(poles[0].elements[0].attributes.SectionID, "section");
    assert.equal(poles[1].elements[0].attributes.PolePropertyID, "2");
    assert.equal(poles[1].elements[0].attributes.BetaAngle, "12");
    assert.equal(poles[1].elements[0].attributes.SectionID, undefined);
    assert.equal(find(tree, "Section").attributes.ID, "section");
});

test("reports omitted rad centers instead of guessing elevations", () => {
    const data = monopoleSample();
    delete data.towerInformation.memberGroups[0].memberGroups[0].sourceAttributes.Elevation;
    const result = generateOtxml(data);
    assert.equal(find(parse(result.xml), "RadCenterProperties"), undefined);
    assert(result.warnings.some((warning) => warning.includes("no valid elevation")));
});

test("CLI selects the monopole schema for monopole JSON", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "otxml-pole-"));
    const input = path.join(directory, "input.json");
    const output = path.join(directory, "output.otxml");
    try {
        fs.writeFileSync(input, JSON.stringify(monopoleSample()));
        const run = spawnSync(process.execPath, [path.join(root, "dist", "cli.js"), input, output], { encoding: "utf8" });
        assert.equal(run.status, 0, run.stderr);
        assert.equal(find(parse(fs.readFileSync(output, "utf8")), "PhysicalMember").attributes.PolePropertyID, "1");
    } finally {
        for (const file of [input, output]) if (fs.existsSync(file)) fs.unlinkSync(file);
        fs.rmdirSync(directory);
    }
});

test("generates connector-layout OTXML and validates it against the XSD", () => {
    const data = sample();
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    assert.deepEqual(tree.elements.map((element) => element.name), [
        "Sections", ...(data.materials.length ? ["Materials"] : []), "Nodes", "PanelProperties",
        ...data.panels.map(() => "Panel"), "ProjectData", "TowerInformation",
    ]);
    assert.equal(find(tree, "PanelProperty").name, "PanelProperty");
    assert(result.warnings.some((warning) => warning.includes("46 panels") && warning.includes("2")));
    assert(result.warnings.some((warning) => warning.includes("Section 3")));
});

test("common values override source attributes and XML metacharacters round-trip", () => {
    const input = sample();
    input.projectData.siteName = "Changed & <site> \"one\"";
    input.nodes[0].x = 123.25;
    input.members[0].betaAngleDegrees = 42;
    input.sections[0].dimensions.Radius = 1.5;
    input.panels[0].label = "Changed";
    const xml = parse(generateOtxml(input).xml);
    assert.equal(find(xml, "ProjectData").attributes.SiteName, input.projectData.siteName);
    assert.equal(find(xml, "Node").attributes.X, "123.25");
    assert.equal(find(xml, "PhysicalMember").attributes.BetaAngle, "42");
    assert.equal(find(xml, "Section").attributes.Radius, "1.5");
    assert.equal(find(xml, "PanelProperties").elements[0].attributes.Label, "Changed");
    assert.equal(find(xml, "ProjectData").attributes.CustApplicationId, "OpenTower Connector");
});

test("rejects unsupported, incomplete and inconsistent input rather than discarding it", () => {
    const cases = [
        [(d) => { d.schemaVersion = "2.0"; }, /schemaVersion/],
        [(d) => { d.units.nodeCoordinates.unit = "ft"; }, /unit conversion/],
        [(d) => { d.members[0].startNodeId = "missing"; }, /missing node/],
        [(d) => { d.panels[0].legs[0].members.push("1"); }, /Duplicate member reference/],
        [(d) => { d.materials.push({ id: "1" }); }, /materials\[0\].name/],
        [(d) => { d.sections[0].dimensions.ID = 123; }, /Unsupported field/],
        [(d) => { d.extra = "not supported"; }, /Unsupported field/],
        [(d) => { d.projectData.sourceAttributes.Unknown = "value"; }, /XSD validation failed/],
    ];
    for (const [mutate, error] of cases) {
        const input = sample();
        mutate(input);
        assert.throws(() => generateOtxml(input), error);
    }
});

test("reports an unavailable XSD validator instead of returning unvalidated XML", () => {
    assert.throws(() => generateOtxml(sample(), { pythonExecutable: path.join(root, "no-such-python") }), /Cannot run Python/);
});

test("connector profile writes material assignments, contours and actual partial panel count", () => {
    const data = sample();
    delete data.projectData.siteName;
    delete data.towerInformation.tiltX;
    data.towerInformation.partialExport = true;
    data.sections[0].contour = [{ polygonId: "1", x: 0.1, y: 0, z: 0.2 }];
    data.materials.push({ id: "steel", name: "Default Steel", propertiesSource: "assumed", properties: [
        { name: "E", description: "E", value: "205000", unit: "N/mm2" },
    ] });
    data.members[0].materialId = "steel";
    data.members[0].materialAssignmentSource = "assumed";
    data.members[0].startRelease = "00000";
    const xml = parse(generateOtxml(data).xml);
    assert.equal(xml.elements[0].name, "Sections");
    assert.equal(find(xml, "PanelProperty").attributes.PanelID, "T1");
    assert.equal(find(xml, "TowerInformation").attributes.NoofPanel, "2");
    assert.equal(find(xml, "TowerInformation").attributes.SourcePanelCount, "46");
    assert.equal(find(xml, "PolyLine").attributes.RefID, data.sections[0].id);
    assert.equal(find(xml, "PhysicalMember").attributes.MaterialID, "steel");
    assert.equal(find(xml, "PhysicalMember").attributes.StartRelease, "00000");
    assert.equal(find(xml, "MaterialProperty").attributes.Value, "205000");
    const broken = sample();
    broken.members[0].materialId = "missing";
    assert.throws(() => generateOtxml(broken), /missing material/);
    const hidden = sample();
    hidden.members[0].sourceAttributes.MaterialID = "missing";
    assert.throws(() => generateOtxml(hidden), /materialId is required/);
});

function planBracingSample() {
    const data = sample();
    data.schemaVersion = "1.1-draft";
    const panel = data.panels[0];
    const id = panel.legs[0].members.shift();
    const member = data.members.find((entry) => entry.id === id);
    delete member.sectionId;
    member.sourceAttributes.SectionID = "stale";
    member.extractionIssues = ["Missing section."];
    panel.planBracing = "TRIANGULAR Portal";
    panel.memberGroups = [{ id: "9510", type: "PlanBracing", label: "PlanBracing 1", members: [id] }];
    data.towerInformation.memberGroups = [{ id: "9000", type: "BaseStructure", label: "Base", members: [], propertySets: [
        { name: "Future", properties: [{ name: "Factors", type: "IFCPROPERTYLISTVALUE", value: [1, null, true] }] },
    ] }];
    return { data, panel, member };
}

test("1.1-draft writes plan bracing and defaults only missing section assignments", () => {
    const { data, member } = planBracingSample();
    const assigned = data.members.find((entry) => entry.sectionId !== undefined && entry.sectionId !== "1");
    assert(assigned);
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    const details = find(tree, "PlanBracingDetails");
    const group = details.elements[0];
    assert.equal(group.name, "PlanBracing");
    assert.deepEqual(group.attributes, { ID: "9510", Name: "PlanBracing 1" });
    assert.equal(group.elements[0].name, "PhysicalMember");
    assert.equal(group.elements[0].attributes.ID, member.id);
    assert.equal(group.elements[0].attributes.SectionID, "1");
    assert.equal(find(tree, "PanelProperty").attributes.PlanBracing, "TRIANGULAR Portal");
    assert.match(result.xml, new RegExp(`<PhysicalMember[^>]*\\bID="${assigned.id}"[^>]*\\bSectionID="${assigned.sectionId}"`));
    assert.equal(member.sectionId, undefined);
    assert(result.warnings.some((warning) => warning.includes('default SectionID="1" for 1 members')));
    assert(result.warnings.some((warning) => warning.includes("remain in Common X")));
});

test("1.1-draft rejects missing fallback definitions, invalid references, and unmapped groups containing members", () => {
    const cases = [
        [({ data }) => { data.sections = data.sections.filter((section) => section.id !== "1"); }, /default section 1 is not defined/],
        [({ member }) => { member.sectionId = "does-not-exist"; }, /references a missing section/],
        [({ panel }) => { panel.memberGroups[0].members = ["does-not-exist"]; }, /Missing referenced member/],
        [({ panel }) => { panel.memberGroups[0].type = "FutureType"; }, /plan bracing is declared|cannot represent members/],
    ];
    for (const [mutate, error] of cases) {
        const fixture = planBracingSample();
        mutate(fixture);
        assert.throws(() => generateOtxml(fixture.data), error);
    }
});

test("ignores support members and support-only nodes but preserves shared tower nodes", () => {
    const data = sample();
    data.schemaVersion = "1.1-draft";
    const id = data.panels[0].legs[0].members.shift();
    const member = data.members.find((entry) => entry.id === id);
    delete member.betaAngleDegrees;
    delete member.sectionId;
    delete member.propertySets;
    const sharedNode = data.members.find((entry) => entry.id !== id).startNodeId;
    member.endNodeId = sharedNode;
    member.startNodeId = "support-only-node";
    data.nodes.push({ id: "support-only-node", x: 1, y: 2, z: 3 });
    data.towerInformation.memberGroups = [{ id: "supports", type: "Supports", label: "Supports", members: [id] }];
    data.sections.find((section) => section.id === "1").contour = [{ polygonId: "1", x: 0, y: 0, z: 1 }];
    const before = JSON.stringify(data);
    const result = generateOtxml(data);
    const tree = parse(result.xml);
    assert.equal(JSON.stringify(data), before);
    assert.equal(find(tree, "Support"), undefined);
    assert.equal(find(tree, "Supports"), undefined);
    assert.equal(find(tree, "SupportMember"), undefined);
    assert.equal(find(tree, "SupportSections"), undefined);
    assert.equal(find(tree, "SupportSection"), undefined);
    assert.equal(find(tree, "SupportPolyLine"), undefined);
    assert.equal(find(tree, "SupportNodes"), undefined);
    const nodes = find(tree, "Nodes").elements.map((entry) => entry.attributes.ID);
    assert(!nodes.includes("support-only-node"));
    assert(nodes.includes(sharedNode));
    assert(result.warnings.some((warning) => warning.includes("Ignored 1 support members")));
    assert(!result.warnings.some((warning) => warning.includes("default SectionID")));
    assert(find(tree, "Sections").elements.some((entry) => entry.name === "Section" && entry.attributes.ID === "1"));
});

test("CLI writes validated output without overwriting existing files", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "otxml-generator-"));
    const output = path.join(directory, "output.otxml");
    try {
        const run = (...args) => spawnSync(process.execPath, [path.join(root, "dist", "cli.js"), samplePath, output, ...args], { encoding: "utf8" });
        const first = run();
        assert.equal(first.status, 0, first.stderr);
        assert.equal(find(parse(fs.readFileSync(output, "utf8")), "PanelProperty").name, "PanelProperty");
        const second = run();
        assert.notEqual(second.status, 0);
        assert.match(second.stderr, /EEXIST/);
        assert.equal(find(parse(fs.readFileSync(output, "utf8")), "PanelProperty").name, "PanelProperty");
        const flag = run("--connector");
        assert.notEqual(flag.status, 0);
        assert.match(flag.stderr, /Usage: otxml-generator input\.json output\.otxml/);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
