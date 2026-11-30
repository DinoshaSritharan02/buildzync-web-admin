import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminProjectDetail,
  AdminProjectsQuery,
  AdminProjectsQueryResponse,
} from './projects.models';

export interface ProjectsRepository {
  queryProjects(query: AdminProjectsQuery): Observable<AdminProjectsQueryResponse>;
  getProjectDetail(projectId: string): Observable<AdminProjectDetail>;
}

export const PROJECTS_REPOSITORY = new InjectionToken<ProjectsRepository>('PROJECTS_REPOSITORY');
