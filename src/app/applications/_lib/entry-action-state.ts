export type EntryActionState = { status: "idle" | "success" | "error"; message: string };
export const initialEntryActionState: EntryActionState = { status: "idle", message: "" };
