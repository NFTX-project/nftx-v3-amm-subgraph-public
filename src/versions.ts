

export class VersionsClass {
  getSchemaVersion(): string {
    return "4.0.0";;
  }

  getSubgraphVersion(): string {
    return "1.5.0";;
  }

  getMethodologyVersion(): string {
    return "1.0.0";;
  }
}


export const Versions = new VersionsClass();
