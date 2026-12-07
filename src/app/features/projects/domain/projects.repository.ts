import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminProjectDetail,
  AdminProjectHoldRequest,
  AdminProjectsQuery,
  AdminProjectsQueryResponse,
} from './projects.models';

export interface ProjectsRepository {
  queryProjects(query: AdminProjectsQuery): Observable<AdminProjectsQueryResponse>;
  getProjectDetail(projectId: string): Observable<AdminProjectDetail>;
  holdProject(projectId: string, request: AdminProjectHoldRequest): Observable<AdminProjectDetail>;
  resumeProject(projectId: string, request: AdminProjectHoldRequest): Observable<AdminProjectDetail>;
}

export const PROJECTS_REPOSITORY = new InjectionToken<ProjectsRepository>('PROJECTS_REPOSITORY');
