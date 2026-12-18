import { serialize } from "./generator";
import { validateCommonData } from "./validation";
import { validateOtxml } from "./xsd";
import { DEFAULT_SECTION_ID } from "./model";
import { supportMembers } from "./supports";

export * from "./model";

export interface GenerateResult { xml: string; warnings: string[]; }

export function generateOtxml(data: unknown, options: { pythonExecutable?: string } = {}): GenerateResult {
    const warnings: string[] = [];
    validateCommonData(data, warnings);
    const monopole = data.towerInformation.type.toLowerCase() === "monopole";
    const xml = serialize(data, warnings);
    validateOtxml(xml, options.pythonExecutable, monopole ? "monopole" : "sst");
    const ignoredSupports = new Set(supportMembers(data).map((member) => member.id));
    const mountIds = new Set((data.mounts || []).reduce<string[]>((all, mount) => all.concat(mount.members), []));
    const pipeIds = new Set((data.mountPipes || []).reduce<string[]>((all, pipe) => all.concat(pipe.members), []));
    const mountMissing = data.members.filter((member) => mountIds.has(member.id) && member.sectionId === undefined).length;
    if (mountMissing) warnings.push(`${mountMissing} mount members have no SectionID; it was omitted. The connector needs valid section assignments to render these members.`);
    const pipeMissing = data.members.filter((member) => pipeIds.has(member.id) && member.sectionId === undefined).length;
    if (pipeMissing) warnings.push(`Used default SectionID="${DEFAULT_SECTION_ID}" for ${pipeMissing} mount pipe members with no section assignment; verify section geometry against the source before rendering.`);
    const defaults = data.members.filter((member) => !ignoredSupports.has(member.id) && !mountIds.has(member.id) && !pipeIds.has(member.id) && member.sectionId === undefined).length;
    if (defaults && monopole) warnings.push(`${defaults} pole members have no section assignment; SectionID was omitted rather than invented.`);
    if (defaults && !monopole) warnings.push(`Used default SectionID="${DEFAULT_SECTION_ID}" for ${defaults} members with no section assignment; these are not recovered sections.`);
    if (!monopole && data.panels!.length !== data.towerInformation.declaredPanelCount) {
        warnings.push(`Source declares ${data.towerInformation.declaredPanelCount} panels but contains ${data.panels!.length}; missing panels are not generated.`);
    }
    for (const section of data.sections) {
        if (Object.values(section.dimensions).some((value) => value < 0)) warnings.push(`Section ${section.id} has negative dimensions; preserved from input without engineering validation.`);
    }
    return { xml, warnings };
}
