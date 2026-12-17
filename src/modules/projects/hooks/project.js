import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createProject,
  deleteProject,
  getProjectById,
  getProjects,
  renameProject,
} from "../actions";

export const useGetProjects = (options = {}) => {
  return useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
    ...options,
  });
};

export const useCreateProject = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value) => createProject(value),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["status"] });
    },
  });
};

export const useGetProjectById = (projectId) => {
  return useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProjectById(projectId),
    enabled: Boolean(projectId),
  });
};

export const useRenameProject = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, name }) => renameProject(projectId, name),
    onSuccess: (updatedProject) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      if (updatedProject?.id) {
        queryClient.invalidateQueries({ queryKey: ["project", updatedProject.id] });
      }
    },
  });
};

export const useDeleteProject = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId) => deleteProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
};
