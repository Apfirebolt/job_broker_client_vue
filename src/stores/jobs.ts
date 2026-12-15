import { defineStore } from 'pinia';
import { AxiosError } from 'axios';
import httpClient from '../plugins/interceptor';

export type JobPriority = 'low' | 'normal' | 'high';
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export type GpuCount = 1 | 2 | 4 | 8;

// Summary shape returned by GET /api/jobs and GET /api/jobs/queue
export interface JobSummary {
  id: string;
  team: string;
  gpus: number;
  priority: JobPriority;
  status: JobStatus;
  submitted_at: string;
  started_at: string | null;
  node_id: string | null;
}

// Detailed shape returned by POST /api/jobs, GET /api/jobs/:id, and POST /api/jobs/:id/cancel
export interface JobDetail extends JobSummary {
  idempotency_key: string;
  estimated_minutes: number;
  actual_minutes: number;
  outcome: string | null;
  finished_at: string | null;
  error_message: string | null;
  gpu_hours: number;
  cost: number;
  wait_time_seconds: number;
  execution_time_seconds: number;
}

export interface SubmitJobPayload {
  team: string;
  gpus: GpuCount | number;
  estimated_minutes: number;
  priority?: JobPriority;
  idempotency_key: string;
  actual_minutes?: number;
  outcome?: string;
  submitted_at?: string;
}

export interface CancelJobPayload {
  job_id: string;
  reason?: string;
}

export interface CostReportParams {
  start_time: string;
  end_time: string;
}

export interface CostReportTeam {
  team: string;
  gpu_hours: number;
  direct_job_cost: number;
  idle_allocated_cost: number;
  total_cost: number;
  total_jobs: number;
  succeeded_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  p50_wait_time_seconds: number;
  p95_wait_time_seconds: number;
  p99_wait_time_seconds: number;
}

export interface CostReport {
  start_time: string;
  end_time: string;
  total_cluster_cost: number;
  total_idle_cost: number;
  teams: CostReportTeam[];
}

export interface TraceReplayResult {
  jobs_submitted: number;
  jobs_failed: number;
  unique_teams: number;
  teams: string[];
}

interface ApiErrorResponse {
  message?: string;
  detail?: string;
}

interface JobsState {
  jobs: JobSummary[];
  queue: JobSummary[];
  selectedJob: JobDetail | null;
  costReport: CostReport | null;
  replayResult: TraceReplayResult | null;
  loading: boolean;
  actionLoading: boolean;
  error: string | null;
}

export const useJobsStore = defineStore('jobs', {
  state: (): JobsState => ({
    jobs: [],
    queue: [],
    selectedJob: null,
    costReport: null,
    replayResult: null,
    loading: false,
    actionLoading: false,
    error: null,
  }),

  getters: {
    queuedJobs: (state): JobSummary[] =>
      state.jobs.filter((j) => j.status === 'queued'),

    runningJobs: (state): JobSummary[] =>
      state.jobs.filter((j) => j.status === 'running'),

    completedJobs: (state): JobSummary[] =>
      state.jobs.filter((j) => ['succeeded', 'failed', 'cancelled'].includes(j.status)),

    queuedCount(): number {
      return this.queue.length || this.queuedJobs.length;
    },

    runningCount(): number {
      return this.runningJobs.length;
    },

    totalAllocatedGpus(): number {
      return this.runningJobs.reduce((sum, job) => sum + job.gpus, 0);
    },
  },

  actions: {
    extractErrorMessage(error: unknown): string {
      if (error instanceof AxiosError) {
        const data = error.response?.data as ApiErrorResponse | undefined;
        if (data?.message) return data.message;
        if (data?.detail) return data.detail;
      }
      return 'Failed to communicate with job broker service.';
    },

    toSummary(job: JobDetail): JobSummary {
      return {
        id: job.id,
        team: job.team,
        gpus: job.gpus,
        priority: job.priority,
        status: job.status,
        submitted_at: job.submitted_at,
        started_at: job.started_at,
        node_id: job.node_id,
      };
    },

    syncJobInLists(updated: JobDetail): void {
      const summary = this.toSummary(updated);

      const jobIndex = this.jobs.findIndex((j) => j.id === updated.id);
      if (jobIndex !== -1) {
        this.jobs[jobIndex] = summary;
      }

      const queueIndex = this.queue.findIndex((j) => j.id === updated.id);
      if (updated.status === 'queued') {
        if (queueIndex !== -1) {
          this.queue[queueIndex] = summary;
        } else {
          this.queue.push(summary);
        }
      } else if (queueIndex !== -1) {
        this.queue.splice(queueIndex, 1);
      }

      if (this.selectedJob?.id === updated.id) {
        this.selectedJob = updated;
      }
    },

    // GET /api/jobs
    async fetchJobs(): Promise<JobSummary[]> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<JobSummary[]>('jobs');
        this.jobs = response.data;
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return [];
      } finally {
        this.loading = false;
      }
    },

    // GET /api/jobs/queue
    async fetchQueue(): Promise<JobSummary[]> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<JobSummary[]>('jobs/queue');
        this.queue = response.data;
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return [];
      } finally {
        this.loading = false;
      }
    },

    // delete all jobs
    async deleteAllJobs(): Promise<boolean> {
      this.actionLoading = true;
      this.error = null;

      try {
        await httpClient.delete('jobs/all');
        this.jobs = [];
        this.queue = [];
        this.selectedJob = null;
        return true;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return false;
      } finally {
        this.actionLoading = false;
      }
    },

    // GET /api/jobs/:id
    async fetchJobById(jobId: string): Promise<JobDetail | null> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<JobDetail>(`jobs/${jobId}`);
        this.selectedJob = response.data;
        this.syncJobInLists(response.data);
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.loading = false;
      }
    },

    // GET /api/jobs/cost-report
    async generateCostReport(params: CostReportParams): Promise<CostReport | null> {
      this.actionLoading = true;
      this.error = null;

      try {
        const response = await httpClient.get<CostReport>('jobs/cost-report', {
          params,
        });
        this.costReport = response.data;
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.actionLoading = false;
      }
    },

    // POST /api/jobs/replay/trace (CSV multipart upload)
    async replayTraceCsv(file: File): Promise<TraceReplayResult | null> {
      this.actionLoading = true;
      this.error = null;

      try {
        const formData = new FormData();
        formData.append('file', file);

        const response = await httpClient.post<TraceReplayResult>(
          'jobs/replay/trace',
          formData,
          {
            headers: {
              'Content-Type': 'multipart/form-data',
            },
          }
        );

        this.replayResult = response.data;

        if (response.data.jobs_submitted > 0) {
          await Promise.all([this.fetchJobs(), this.fetchQueue()]);
        }

        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.actionLoading = false;
      }
    },

    // POST /api/jobs
    async submitJob(payload: SubmitJobPayload): Promise<JobDetail | null> {
      this.actionLoading = true;
      this.error = null;

      try {
        const requestBody: SubmitJobPayload = {
          team: payload.team,
          gpus: payload.gpus,
          estimated_minutes: payload.estimated_minutes,
          priority: payload.priority ?? 'normal',
          idempotency_key: payload.idempotency_key,
          ...(payload.actual_minutes !== undefined && { actual_minutes: payload.actual_minutes }),
          ...(payload.outcome !== undefined && { outcome: payload.outcome }),
          ...(payload.submitted_at !== undefined && { submitted_at: payload.submitted_at }),
        };

        const response = await httpClient.post<JobDetail>('jobs', requestBody);
        const created = response.data;
        const summary = this.toSummary(created);

        // Avoid duplicates if the server returned an existing job for a repeated idempotency_key
        const existingIndex = this.jobs.findIndex((j) => j.id === created.id);
        if (existingIndex === -1) {
          this.jobs.unshift(summary);
        } else {
          this.jobs[existingIndex] = summary;
        }

        if (created.status === 'queued' && !this.queue.some((j) => j.id === created.id)) {
          this.queue.push(summary);
        }

        this.selectedJob = created;
        return created;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.actionLoading = false;
      }
    },

    // POST /api/jobs/:job_id/cancel
    async cancelJob({ job_id, reason }: CancelJobPayload): Promise<JobDetail | boolean> {
      this.actionLoading = true;
      this.error = null;

      try {
        const response = await httpClient.post<JobDetail | void>(
          `jobs/${job_id}/cancel`,
          reason ? { reason } : {}
        );

        if (response.data && typeof response.data === 'object' && 'id' in response.data) {
          this.syncJobInLists(response.data);
          return response.data;
        }

        // Fallback if backend returns 204 No Content
        const target = this.jobs.find((j) => j.id === job_id);
        if (target) {
          target.status = 'cancelled';
          target.node_id = null;
        }
        this.queue = this.queue.filter((j) => j.id !== job_id);
        if (this.selectedJob?.id === job_id) {
          this.selectedJob.status = 'cancelled';
          this.selectedJob.node_id = null;
        }
        return true;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return false;
      } finally {
        this.actionLoading = false;
      }
    },

    // DELETE /api/jobs/:job_id
    async deleteJob(jobId: string): Promise<boolean> {
      this.actionLoading = true;
      this.error = null;

      try {
        await httpClient.delete(`jobs/${jobId}`);
        this.jobs = this.jobs.filter((j) => j.id !== jobId);
        this.queue = this.queue.filter((j) => j.id !== jobId);

        if (this.selectedJob?.id === jobId) {
          this.selectedJob = null;
        }
        return true;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return false;
      } finally {
        this.actionLoading = false;
      }
    },

    // Alias kept for compatibility with existing views
    async deleteJobById(jobId: string): Promise<boolean> {
      return this.deleteJob(jobId);
    },

    clearReplayResult(): void {
      this.replayResult = null;
    },

    clearSelectedJob(): void {
      this.selectedJob = null;
    },

    clearError(): void {
      this.error = null;
    },
  },
});