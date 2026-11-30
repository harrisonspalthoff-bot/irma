export interface Repository {mode:'synthetic'|'foundry';getScenario(story:{runId:string;scenarioId:string}):Promise<any>}

/** V5 is the active posture-driven UI. V3 Repository retained only for regression. */
export interface V5Repository {
  mode: 'synthetic'|'foundry';
  assets: Array<{id:string;label:string;kind:string;zone:string;x:number;y:number;short:string;manufacturer?:string;model?:string;serial_number?:string;firmware?:string;rated_capacity?:string;specs?:Record<string,unknown>}>;
  dependencies?: Array<{consumer:string;provider:string;relation:string;basis:string;edge_kind:string}>;
  questions: Array<Record<string,unknown>>;
  levels: Array<{level:number;declared_down:string[];contained?:string[];label?:string}>;
  claims: Array<Record<string,unknown>>;
  calibration?: {version: string; sha256: string; rows: Array<Record<string, unknown>>};
  getProfile(answers:Record<string,boolean>):Promise<{profileKey:string;profile:unknown;outcomes:any[]}>;
  getAssetStates(scenarioKey:string|null):Promise<any[]|null>;
  getRunDetails?(scenarioKey:string):Promise<{run:Record<string,unknown>;costs:Record<string,unknown>[]}>;
  getRegulatoryItems?(scenarioKey:string|null):Promise<any[]|null>;
  /** Exact source-matched order examples; absent unless the selected reader supports this scenario. */
  getOrderExamples?(scenarioKey:string|null):Promise<{scenarioKey:string;totalOrders:number;lateOrders:number;rows:Array<Record<string,unknown>>;sourceZipSha256?:string|null;sourceEntry?:string;mode?:string}|null>;
}
