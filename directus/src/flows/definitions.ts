/**
 * Directus flows for One Thing to Share. The app needs none today: quotas,
 * permissions and tier changes are enforced in the Express layer, and Directus
 * stamps date_created/date_updated itself. Declare flows here when one is needed;
 * flows:apply creates them by name and keeps their top-level settings in sync.
 */
export interface OperationDef {
  key: string;
  name: string;
  type: string;
  options: Record<string, unknown>;
}

export interface FlowDef {
  name: string;
  icon: string;
  description: string;
  trigger: "event" | "schedule" | "webhook" | "manual" | "operation";
  options: Record<string, unknown>;
  /** Run in order, each on the previous one's success. */
  operations: OperationDef[];
}

export const FLOW_PREFIX = "[One Thing to Share]";

export const FLOWS: FlowDef[] = [];
