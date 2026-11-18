import { createContext, useContext } from "react";

export const WorkspaceRole = createContext<"founder" | "member" | null>(null);
export const useWorkspaceRole = () => useContext(WorkspaceRole);
