import { useProjects } from "./useProjects";
import { useThreads } from "./useThreads";

/**
 * Starting a new chat, shared by the sidebar buttons, the collapsed top bar
 * and the ⌘N / Ctrl+N shortcut (which must work even with the sidebar hidden).
 */
export function useNewChat() {
  const { getProjects } = useProjects();
  const projects = getProjects.data ?? [];
  const { newThread, currentThread } = useThreads();

  // The open chat's project, falling back to the first one if it's gone
  const defaultProjectId =
    projects.find(({ id }) => id === currentThread?.projectId)?.id ??
    projects[0]?.id;

  async function handleNewChat(projectId = defaultProjectId) {
    const project = projects.find(({ id }) => id === projectId);
    if (!project) return;

    try {
      await newThread(project.id, project.path);
    } catch (error) {
      console.error("Failed to create chat", error);
    }
  }

  return { projects, defaultProjectId, handleNewChat };
}
