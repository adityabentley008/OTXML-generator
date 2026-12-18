import { Element, js2xml } from "xml-js";
import { CommonData, DEFAULT_SECTION_ID, Member, MemberGroup, Panel, Pole, SourceAttributes } from "./model";
import { supportOnlyNodeIds } from "./supports";

type AttributeValue = string | number;

function mapped(original: SourceAttributes | undefined, values: Record<string, AttributeValue>): SourceAttributes {
    const result: SourceAttributes = { ...original };
    for (const [key, value] of Object.entries(values)) {
        const previous = original && original[key];
        result[key] = typeof value === "number" && previous !== undefined && previous.trim() !== "" && Number(previous) === value
            ? previous : String(value);
    }
    return result;
}

function element(name: string, attrs: SourceAttributes = {}, children: Element[] = []): Element {
    return { type: "element", name, attributes: attrs, elements: children };
}

function project(data: CommonData): Element {
    const p = data.projectData;
    const original = p.sourceAttributes;
    const attrs: Record<string, AttributeValue> = { ID: p.projectId };
    if (p.siteName !== undefined) attrs.SiteName = p.siteName;
    for (const [plain, underscored, value] of [
        ["SiteLattitude", "Site_Lattitude", p.location.latitudeDegrees],
        ["SiteLongitude", "Site_Longitude", p.location.longitudeDegrees],
        ["SiteAltitude", "Site_Altitude", p.location.altitudeMetres],
    ] as Array<[string, string, number]>) {
        if (!original || plain in original || !(underscored in original)) attrs[plain] = value;
        if (original && underscored in original) attrs[underscored] = value;
    }
    return element("ProjectData", mapped(original, attrs));
}

function tower(data: CommonData): Element {
    const t = data.towerInformation;
    const values: Record<string, AttributeValue> = {
        TowerID: t.id, TowerName: t.name, TowerType: t.type, TowerHeight: t.height,
        NoOfLegs: t.numberOfLegs!, NoofPanel: t.partialExport ? data.panels!.length : t.declaredPanelCount!, BearingAngle: t.bearingAngleDegrees,
        TopFaceWidth: t.topFaceWidth, TopFaceDepth: t.topFaceDepth, BottomFaceWidth: t.bottomFaceWidth,
        BottomFaceDepth: t.bottomFaceDepth,
    };
    for (const [key, value] of Object.entries({ ConcreteHeight: t.concreteHeight, TowerTiltX: t.tiltX, TowerTiltY: t.tiltY, Convention: t.convention, UnitSystem: t.unitSystem, TowerShape: t.towerShape, OTXMLAngle: t.otxmlAngle, Orientation: t.orientation })) {
        if (value !== undefined) values[key] = value;
    }
    if (t.partialExport) { values.SourcePanelCount = t.declaredPanelCount!; values.PartialExport = "True"; }
    return element("TowerInformation", mapped(t.sourceAttributes, values));
}

function panelProperty(panel: Panel): Element {
    return element("PanelProperty", mapped(panel.sourceAttributes && panel.sourceAttributes.panelProperty, {
        PanelID: panel.id, Label: panel.label, Height: panel.height, TopWidth: panel.topWidth,
        BottomWidth: panel.bottomWidth, TopElevation: panel.topElevation, BottomElevation: panel.bottomElevation,
        FaceBracing: panel.faceBracing, PlanBracing: panel.planBracing, HipBracing: panel.hipBracing,
        NumberOfSegments: panel.numberOfSegments, Weight: panel.weight,
    }));
}

function physicalMember(member: Member): Element {
    const original = { ...member.sourceAttributes };
    if (member.tag === undefined) delete original.MemberTag;
    const attrs: Record<string, AttributeValue> = {
        ID: member.id, StartNodeID: member.startNodeId, EndNodeID: member.endNodeId, SectionID: member.sectionId ?? DEFAULT_SECTION_ID,
        ...(member.betaAngleDegrees === undefined ? {} : { BetaAngle: member.betaAngleDegrees }), Label: member.label,
    };
    if (member.tag !== undefined) attrs.MemberTag = member.tag;
    for (const [key, value] of Object.entries({ MaterialID: member.materialId, StartRelease: member.startRelease, EndRelease: member.endRelease, SourceAppElementId: member.sourceElementId })) {
        if (value !== undefined) attrs[key] = value;
    }
    return element("PhysicalMember", mapped(original, attrs));
}

function panelElement(panel: Panel, members: Map<string, Member>): Element {
    const children = (ids: string[]): Element[] => ids.map((id) => {
        const member = members.get(id);
        if (!member) throw new Error(`Missing referenced member ${id}.`);
        return physicalMember(member);
    });
    const legs = element("Legs", {}, panel.legs.map((leg) => element("Leg", { Name: leg.name }, children(leg.members))));
    const faces = element("FaceBracingDetails", {}, panel.faces.map((face) =>
        element("Face", { ID: face.id, Name: face.name }, [element("Segments", {}, face.segments.map((segment) =>
            element("Segment", { ID: segment.id, Name: segment.name }, children(segment.members))))])));
    const plan = (panel.memberGroups || []).filter((group) => group.type === "PlanBracing").map((group) =>
        element("PlanBracing", { ID: group.id, Name: group.label }, children(group.members)));
    return element("Panel", mapped(panel.sourceAttributes && panel.sourceAttributes.panel, { ID: panel.id }), [
        legs, faces, element("PlanBracingDetails", {}, plan), element("HipBracingDetails"),
    ]);
}

const sectionDimensionKeys = ["Radius", "WallThickness", "Width", "Depth", "Thickness", "FilletRadius", "EdgeRadius", "OuterDiameter", "InnerDiameter", "Diameter", "Tnom"];

function monopoleProject(data: CommonData): Element {
    const p = data.projectData;
    const original = { ...p.sourceAttributes };
    for (const key of ["SourceAppElementId", "Site_Lattitude", "Site_Longitude", "Site_Altitude"]) delete original[key];
    return element("ProjectData", mapped(original, {
        ID: p.projectId, ...(p.siteName === undefined ? {} : { SiteName: p.siteName }),
        SiteLattitude: p.location.latitudeDegrees, SiteLongitude: p.location.longitudeDegrees,
        SiteAltitude: p.location.altitudeMetres,
    }));
}

function monopoleTower(data: CommonData): Element {
    const t = data.towerInformation;
    const original = { ...t.sourceAttributes };
    for (const key of ["OTXMLAngle", "Orientation", "TowerShape", "NoOfLegs", "NoofPanel", "SourcePanelCount", "PartialExport"]) delete original[key];
    const values: Record<string, AttributeValue> = {
        TowerID: t.id, TowerName: t.name, TowerType: t.type, TowerHeight: t.height,
        BearingAngle: t.bearingAngleDegrees, TopFaceWidth: t.topFaceWidth, TopFaceDepth: t.topFaceDepth,
        BottomFaceWidth: t.bottomFaceWidth, BottomFaceDepth: t.bottomFaceDepth,
    };
    for (const [key, value] of Object.entries({ ConcreteHeight: t.concreteHeight, TowerTiltX: t.tiltX,
        TowerTiltY: t.tiltY, Convention: t.convention, UnitSystem: t.unitSystem })) {
        if (value !== undefined) values[key] = value;
    }
    return element("TowerInformation", mapped(original, values));
}

function poleProperty(pole: Pole): Element {
    const values: Record<string, AttributeValue> = { PoleID: pole.id, Label: pole.label, ComponentName: "Pole" };
    for (const [key, value] of Object.entries({
        SectionLength: pole.sectionLength, TopElevation: pole.topElevation, BottomElevation: pole.bottomElevation,
        TopFlatDiameter: pole.topFlatDiameter, BottomFlatDiameter: pole.bottomFlatDiameter,
        TopTipDiameter: pole.topTipDiameter, BottomTipDiameter: pole.bottomTipDiameter,
        Thickness: pole.thickness, PolesectionType: pole.sectionType,
        TopFlatWidth: pole.topFlatWidth, BottomFlatWidth: pole.bottomFlatWidth,
    })) if (value !== undefined) values[key] = value;
    return element("PoleProperty", mapped(undefined, values));
}

function radCenters(data: CommonData, warnings: string[]): Element[] {
    const result: Element[] = [];
    const seen = new Set<string>();
    const visit = (groups: MemberGroup[] | undefined): void => {
        for (const group of groups || []) {
            if (group.type === "RadCenter") {
                if (seen.has(group.id)) throw new Error(`Duplicate RadCenter ID ${group.id}.`);
                seen.add(group.id);
                const source = group.sourceAttributes || {};
                const properties = (group.propertySets || []).reduce<Array<{ name: string; value?: unknown }>>(
                    (all, set) => all.concat(set.properties), []);
                const value = (name: string): string | undefined => {
                    if (source[name] !== undefined) return source[name];
                    const matches = properties.filter((property) => property.name === name && (typeof property.value === "string" || typeof property.value === "number"));
                    return matches.length === 1 ? String(matches[0].value) : undefined;
                };
                const elevation = value("Elevation");
                if (elevation === undefined || elevation.trim() === "" || !Number.isFinite(Number(elevation))) {
                    warnings.push(`RadCenter ${group.id} has no valid elevation and was not written to OTXML.`);
                } else {
                    const attrs: SourceAttributes = { ID: group.id, Elevation: elevation, ComponentName: "RadCenter" };
                    const operator = value("Operator");
                    if (operator !== undefined) attrs.Operator = operator;
                    const sourceId = source.SourceAppElementId || value("SourceAppElement ID of RadCenter");
                    if (sourceId !== undefined) attrs.SourceAppElementId = sourceId;
                    result.push(element("RadCenterProperty", attrs));
                }
            }
            visit(group.memberGroups);
        }
    };
    visit(data.projectData.memberGroups);
    visit(data.towerInformation.memberGroups);
    for (const pole of data.poles || []) visit(pole.memberGroups);
    return result;
}

function mountElements(data: CommonData, radCenterElements: Element[], warnings: string[]): Element[] {
    const mounts = data.mounts || [];
    if (!mounts.length) return [];
    const members = new Map(data.members.map((member): [string, Member] => [member.id, member]));
    const radIds = new Set(radCenterElements.map((rad) => rad.attributes!.ID));
    const nodeIds = new Set<string>();
    let missingRadCenters = 0;
    let omittedDetails = false;
    const properties = mounts.map((mount) => {
        const values: Record<string, AttributeValue> = { ID: mount.id, Label: mount.label, ComponentName: "Mount" };
        for (const [key, value] of Object.entries({
            Name: mount.name, Type: mount.type, Elevation: mount.elevation, Manufacturer: mount.manufacturer,
            ModelName: mount.modelName, Location: mount.location, Azimuth: mount.azimuth,
            AbsoluteAzimuth: mount.absoluteAzimuth, Height: mount.height, Width: mount.width,
            Standoff: mount.standoff, Weight: mount.weight, Classification: mount.classification,
            NumberOfFaces: mount.numberOfFaces, FaceRotation: mount.faceRotation,
            Operator: mount.operator, SourceAppElementId: mount.sourceElementId,
        })) if (value !== undefined) values[key] = value;
        if (mount.radCenterIfcId !== undefined) {
            if (radIds.has(mount.radCenterIfcId)) values.RadCenterID = mount.radCenterIfcId;
            else missingRadCenters++;
        }
        return element("MountProperty", mapped(undefined, values));
    });
    const mountList = mounts.map((mount) => element("Mount", { ID: mount.id }, mount.members.map((id) => {
        const member = members.get(id)!;
        nodeIds.add(member.startNodeId);
        nodeIds.add(member.endNodeId);
        const values: Record<string, AttributeValue> = {
            ID: member.id, RefID: mount.id, MountPropertyID: mount.id,
            StartNodeID: member.startNodeId, EndNodeID: member.endNodeId, Label: member.label,
        };
        for (const [key, value] of Object.entries({
            SectionID: member.sectionId, betaAngle: member.betaAngleDegrees, Type: member.memberType,
            TypeOfMember: member.typeOfMember, WindDescription: member.windDescription,
            SectionName: member.sectionName, MaterialName: member.materialName,
            SourceAppElementId: member.sourceElementId,
        })) if (value !== undefined) values[key] = value;
        if (member.sectionProfile !== undefined || member.materialId !== undefined || member.startRelease !== undefined ||
            member.endRelease !== undefined || member.tag !== undefined || member.sourceAttributes !== undefined) omittedDetails = true;
        return element("MountMember", mapped(undefined, values));
    })));
    for (const pipe of data.mountPipes || []) for (const id of pipe.members) {
        const member = members.get(id)!;
        nodeIds.add(member.startNodeId);
        nodeIds.add(member.endNodeId);
    }
    if (missingRadCenters) warnings.push(`${missingRadCenters} mounts reference rad centers that were not written; their RadCenterID was omitted.`);
    if (omittedDetails) warnings.push("Some mount member profile labels, assignments, releases, tags or source attributes cannot be represented in MountMember and remain in Common X.");
    const mountNodes = data.nodes.filter((node) => nodeIds.has(node.id))
        .map((node) => element("MountNode", mapped(undefined, { ID: node.id, X: node.x, Y: node.y, Z: node.z })));
    return [element("MountProperties", {}, properties), element("Mounts", {}, mountList), element("MountNodes", {}, mountNodes)];
}

function mountPipeElements(data: CommonData, warnings: string[]): Element[] {
    const pipes = data.mountPipes || [];
    if (!pipes.length) return [];
    const members = new Map(data.members.map((member): [string, Member] => [member.id, member]));
    const byMount = new Map<string, Element[]>();
    let omittedDetails = false;
    const properties = pipes.map((pipe) => {
        const values: Record<string, AttributeValue> = {
            ID: pipe.id, Label: pipe.label, ComponentName: "MountPipe", MountRefId: pipe.mountId,
        };
        for (const [key, value] of Object.entries({
            Name: pipe.name, Manufacturer: pipe.manufacturer, ModelName: pipe.modelName, Location: pipe.location,
            Type: pipe.type, Classification: pipe.classification, Allocation: pipe.allocation, LrOrdinalNumber: pipe.lrOrdinalNumber,
            AntennaRefId: pipe.antennaRefId, AntennaNames: pipe.antennaNames, FaceRef: pipe.faceRef, Face: pipe.face,
            AntennaOrientation: pipe.antennaOrientation, AdjacentForeignPipe: pipe.adjacentForeignPipe,
            MaterialName: pipe.materialName, SourceAppElementId: pipe.sourceElementId, Elevation: pipe.elevation,
            LateralOffset: pipe.lateralOffset, VerticalOffset: pipe.verticalOffset, HorizontalOffset: pipe.horizontalOffset,
            TopElevation: pipe.topElevation, BottomElevation: pipe.bottomElevation, Height: pipe.height,
            OuterDia: pipe.outerDiameter, InnerDia: pipe.innerDiameter, Weight: pipe.weight, Thickness: pipe.thickness,
            AbsoluteAzimuth: pipe.absoluteAzimuth, AdjacentForeignPipeDistance: pipe.adjacentForeignPipeDistance,
        })) if (value !== undefined) values[key] = value;
        if (pipe.yaw !== undefined || pipe.pitch !== undefined || pipe.roll !== undefined) omittedDetails = true;
        const entries = byMount.get(pipe.mountId) || [];
        for (const id of pipe.members) {
            const member = members.get(id)!;
            const attrs: Record<string, AttributeValue> = {
                ID: member.id, RefID: pipe.id, MountPipePropertyID: pipe.id,
                StartNodeID: member.startNodeId, EndNodeID: member.endNodeId, Label: member.label,
                SectionID: member.sectionId ?? DEFAULT_SECTION_ID,
            };
            if (member.sourceElementId !== undefined) attrs.SourceAppElementId = member.sourceElementId;
            if (member.betaAngleDegrees !== undefined || member.materialId !== undefined || member.startRelease !== undefined ||
                member.endRelease !== undefined || member.tag !== undefined || member.sourceAttributes !== undefined) omittedDetails = true;
            entries.push(element("MountPipeMember", mapped(undefined, attrs)));
        }
        byMount.set(pipe.mountId, entries);
        return element("MountPipeProperty", mapped(undefined, values));
    });
    warnings.push("Mount pipe dimensions and elevation units are unconfirmed; values are written unchanged. Verify calculated endpoints and units before use.");
    if (omittedDetails) warnings.push("Mount pipe orientation or member details cannot be represented in OTXML and remain in Common X.");
    return [element("MountPipesProperties", {}, properties),
        element("MountPipes", {}, [...byMount].map(([id, entries]) => element("Mount", { ID: id }, entries)))];
}

function serializeMonopole(data: CommonData, warnings: string[]): string {
    const members = new Map(data.members.map((member): [string, Member] => [member.id, member]));
    const poles = data.poles!;
    const omittedNodes = supportOnlyNodeIds(data);
    const nodes = data.nodes.filter((node) => !omittedNodes.has(node.id))
        .map((node) => element("Node", mapped(node.sourceAttributes, { ID: node.id, X: node.x, Y: node.y, Z: node.z })));
    const poleElements = poles.map((pole) => element("Pole", { ID: pole.id }, pole.members.map((id) => {
        const member = members.get(id)!;
        const values: Record<string, AttributeValue> = {
            PolePropertyID: pole.id, ID: member.id, StartNodeID: member.startNodeId,
            EndNodeID: member.endNodeId, Label: member.label,
        };
        if (member.sectionId !== undefined) values.SectionID = member.sectionId;
        if (member.betaAngleDegrees !== undefined) values.BetaAngle = member.betaAngleDegrees;
        return element("PhysicalMember", mapped(undefined, values));
    })));
    const sections = data.sections.map((section) => element("Section", mapped(undefined, {
        ID: section.id, Name: section.shape, ...section.dimensions,
    })));
    const radCenterElements = radCenters(data, warnings);
    if (poles.some((pole) => pole.sectionProfile !== undefined)) warnings.push("Pole section profile labels cannot be represented by monopole.xsd and remain in Common X.");
    if (poles.some((pole) => pole.members.length > 1)) warnings.push("The connector may use only the first physical member of each pole; verify multi-member poles before use.");
    if (data.towerInformation.orientation !== undefined || data.towerInformation.otxmlAngle !== undefined || data.towerInformation.towerShape !== undefined) {
        warnings.push("monopole.xsd does not allow tower Orientation, OTXMLAngle or TowerShape; these values remain in Common X and connector defaults may affect rendering.");
    }
    if (data.materials.length || data.members.some((member) => member.materialId !== undefined || member.startRelease !== undefined || member.endRelease !== undefined || member.tag !== undefined)) {
        warnings.push("Material assignments, releases, and member tags cannot be represented by monopole.xsd and remain in Common X.");
    }
    if (data.sections.some((section) => section.name !== undefined || section.sourceAttributes !== undefined)) {
        warnings.push("Section source names and attributes are not written to monopole OTXML.");
    }
    if (data.projectData.sourceAttributes?.SourceAppElementId !== undefined || data.members.some((member) => member.sourceElementId !== undefined || member.sourceAttributes !== undefined)) {
        warnings.push("Project and member source identifiers or source attributes are not written to monopole OTXML; they remain in Common X.");
    }
    return documentXml([
        monopoleProject(data), monopoleTower(data), element("Nodes", {}, nodes),
        element("PoleProperties", {}, poles.map(poleProperty)), ...poleElements,
        ...(radCenterElements.length ? [element("RadCenterProperties", {}, radCenterElements)] : []),
        ...mountElements(data, radCenterElements, warnings),
        ...mountPipeElements(data, warnings),
        ...(sections.length ? [element("Sections", {}, sections)] : []),
    ]);
}

export function serialize(data: CommonData, warnings: string[] = []): string {
    if (data.towerInformation.type.toLowerCase() === "monopole") return serializeMonopole(data, warnings);
    const members = new Map(data.members.map((member): [string, Member] => [member.id, member]));
    const sections = data.sections.map((section) => {
        const original = { ...section.sourceAttributes };
        for (const key of sectionDimensionKeys) if (!Object.prototype.hasOwnProperty.call(section.dimensions, key)) delete original[key];
        const values: Record<string, AttributeValue> = { ID: section.id, Name: section.shape, ...section.dimensions };
        if (section.name !== undefined) values.SectionName = section.name;
        return [
            element("Section", mapped(original, values)),
            ...(section.contour || []).map((p) => element("PolyLine", mapped(undefined, { RefID: section.id, PolygonID: p.polygonId, X: p.x, Y: p.y, Z: p.z }))),
        ];
    }).reduce<Element[]>((all, entries) => all.concat(entries), []);
    const materials = data.materials.reduce<Element[]>((all, m) => all.concat([
        element("Material", { ID: m.id, Name: m.name }),
        ...m.properties.map((p) => element("MaterialProperty", { RefID: m.id, Name: p.name, Description: p.description, Value: p.value, Unit: p.unit })),
    ]), []);
    const omittedNodes = supportOnlyNodeIds(data);
    const nodes = data.nodes.filter((node) => !omittedNodes.has(node.id)).map((node) => element("Node", mapped(node.sourceAttributes, { ID: node.id, X: node.x, Y: node.y, Z: node.z })));
    const projectElement = project(data);
    const towerElement = tower(data);
    const panelProperties = element("PanelProperties", {}, data.panels!.map(panelProperty));
    const panels = data.panels!.map((panel) => panelElement(panel, members));
    const nodeTable = element("Nodes", {}, nodes);
    const sectionTable = element("Sections", {}, sections);
    const materialTable = materials.length ? [element("Materials", {}, materials)] : [];
    const radCenterElements = data.mounts?.length ? radCenters(data, warnings) : [];
    const elements = [sectionTable, ...materialTable, nodeTable, panelProperties, ...panels, projectElement, towerElement,
        ...(radCenterElements.length ? [element("RadCenterProperties", {}, radCenterElements)] : []),
        ...mountElements(data, radCenterElements, warnings), ...mountPipeElements(data, warnings)];
    return documentXml(elements);
}

function documentXml(elements: Element[]): string {
    const document: Element = {
        declaration: { attributes: { version: "1.0", encoding: "UTF-8" } },
        elements: [element("Staad", {}, elements)],
    };
    return js2xml(document, {
        compact: false, spaces: 2,
        attributeValueFn: (_value, key, _name, current) => String((current as Element).attributes![key])
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
            .replace(/\r/g, "&#13;").replace(/\n/g, "&#10;").replace(/\t/g, "&#9;"),
    });
}
