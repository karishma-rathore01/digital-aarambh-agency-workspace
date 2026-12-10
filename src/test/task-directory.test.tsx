import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceView } from "@/lib/workspace-mvp";
const api=vi.hoisted(()=>({save:vi.fn()}));
vi.mock("@tanstack/react-start",()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock("@/lib/workspace-mvp.functions",()=>({saveWorkspaceTaskDetails:api.save}));
vi.mock("@/components/workspace/delete-record-button",()=>({DeleteRecordButton:()=>null}));
import { TaskDirectory } from "@/components/workspace/task-directory";
const data:WorkspaceView={role:"founder",people:[{id:"alice",name:"Alice"},{id:"bob",name:"Bob"}],clients:[{id:"client",name:"Resort"}],items:[
 {id:"1",title:"Design poster",detail:"Use cream",status:"todo",assignee_ids:["alice"],client_id:"client",posted_at:"2026-12-10T05:00:00Z"},
 {id:"2",title:"Edit reel",detail:"Export 4K",status:"done",assignee_ids:["bob"],posted_at:"2026-12-09T05:00:00Z"},
 {id:"3",title:"Review content",status:"in_progress",assignee_ids:["alice","bob"],posted_at:"2026-12-09T05:00:00Z"},
]};
function mount(value:WorkspaceView=data) {
 const assign=vi.fn(); render(<QueryClientProvider client={new QueryClient()}><TaskDirectory data={value} userId="alice" onAssign={assign}/></QueryClientProvider>);return assign;
}
describe("Task assignment register",()=>{
 it("shows existing records without exposing status workflow and filters by selected member",()=>{
  const assign=mount();
  expect(screen.getByText("Edit reel")).toBeInTheDocument();
  expect(screen.queryByText(/^(to do|in progress|done)$/i)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:/Alice/}));
  expect(screen.getByText("Design poster")).toBeInTheDocument();
  expect(screen.getByText("Review content")).toBeInTheDocument();
  expect(screen.queryByText("Edit reel")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Assign task"}));expect(assign).toHaveBeenCalledWith("alice");
 });
 it("searches briefs and restricts the edit control to the Founder",()=>{
  mount({...data,role:"member",items:data.items.filter(i=>i.assignee_ids?.includes("alice"))});
  fireEvent.change(screen.getByRole("textbox",{name:"Search task details"}),{target:{value:"cream"}});
  expect(screen.getByText("Design poster")).toBeInTheDocument();
  expect(screen.queryByText("Review content")).not.toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Edit"})).not.toBeInTheDocument();
 });
 it("keeps a failed task detail draft in the editor",async()=>{
  api.save.mockRejectedValueOnce(new Error("Offline"));
  mount();
  const record=screen.getByText("Design poster").closest("article")!;
  const view=within(record);
  fireEvent.click(view.getByRole("button",{name:"Edit"}));
  fireEvent.change(view.getByRole("textbox",{name:"Task instructions"}),{target:{value:"New instructions"}});
  fireEvent.click(view.getByRole("button",{name:"Save details"}));
  expect(await view.findByRole("alert")).toHaveTextContent("Offline");
  expect(view.getByRole("textbox",{name:"Task instructions"})).toHaveValue("New instructions");
 });
});
