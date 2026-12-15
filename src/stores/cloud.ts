import { defineStore } from 'pinia';
import { AxiosError } from 'axios';
import httpClient from '../plugins/interceptor';

export type NodeType = 'gpu-s' | 'gpu-m' | 'gpu-l';
export type NodeStatus = 'launching' | 'ready' | 'draining' | 'failed' | 'terminated';

export interface CloudNode {
  id: string;
  node_type: NodeType;
  total_gpus: number;
  used_gpus: number;
  free_gpus: number;
  price_per_hour: number;
  is_interruptible: boolean;
  status: NodeStatus;
  assigned_team: string | null;
  launched_at: string;
  ready_at: string | null;
  terminated_at: string | null;
  last_idle_at: string | null;
  total_cost: number;
}

export interface LaunchNodePayload {
  node_type: NodeType;
  is_interruptible: boolean;
}

interface ApiErrorResponse {
  message?: string;
  detail?: string;
}

interface CloudState {
  nodes: CloudNode[];
  selectedNode: CloudNode | null;
  loading: boolean;
  actionLoading: boolean;
  error: string | null;
}

export const NODE_PRICING: Record<NodeType, { gpus: number; onDemand: number; spot: number }> = {
  'gpu-s': { gpus: 1, onDemand: 1.0, spot: 0.35 },
  'gpu-m': { gpus: 4, onDemand: 4.5, spot: 1.575 },
  'gpu-l': { gpus: 8, onDemand: 8.5, spot: 2.975 },
};

export const MAX_ACTIVE_NODES = 10;

export const useCloudStore = defineStore('cloud', {
  state: (): CloudState => ({
    nodes: [],
    selectedNode: null,
    loading: false,
    actionLoading: false,
    error: null,
  }),

  getters: {
    activeNodes: (state): CloudNode[] =>
      state.nodes.filter((n) => !n.terminated_at && ['launching', 'ready', 'draining'].includes(n.status)),

    readyNodes: (state): CloudNode[] =>
      state.nodes.filter((n) => !n.terminated_at && n.status === 'ready'),

    activeNodeCount(): number {
      return this.activeNodes.length;
    },

    canLaunchNode(): boolean {
      return this.activeNodeCount < MAX_ACTIVE_NODES;
    },

    totalClusterGpus(): number {
      return this.activeNodes.reduce((sum, node) => sum + node.total_gpus, 0);
    },

    freeReadyGpus(): number {
      return this.readyNodes.reduce((sum, node) => sum + node.free_gpus, 0);
    },

    currentHourlyBurn(): number {
      return Number(
        this.activeNodes.reduce((sum, node) => sum + node.price_per_hour, 0).toFixed(2)
      );
    },

    cumulativeSpend: (state): number =>
      Number(state.nodes.reduce((sum, node) => sum + node.total_cost, 0).toFixed(2)),
  },

  actions: {
    extractErrorMessage(error: unknown): string {
      if (error instanceof AxiosError) {
        const data = error.response?.data as ApiErrorResponse | undefined;
        if (data?.message) return data.message;
        if (data?.detail) return data.detail;
        if (error.response?.status === 503) {
          return 'CapacityUnavailable: Provider temporarily has no nodes available.';
        }
      }
      return 'Failed to communicate with cloud node service.';
    },

    // GET /api/nodes
    async fetchNodes(): Promise<CloudNode[]> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<CloudNode[]>('nodes');
        this.nodes = response.data;
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return [];
      } finally {
        this.loading = false;
      }
    },

    // GET /api/nodes/:node_id
    async fetchNodeById(nodeId: string): Promise<CloudNode | null> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<CloudNode>(`nodes/${nodeId}`);
        this.selectedNode = response.data;

        const index = this.nodes.findIndex((n) => n.id === nodeId);
        if (index !== -1) {
          this.nodes[index] = response.data;
        }
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.loading = false;
      }
    },

    // POST /api/nodes
    async launchNode(payload: LaunchNodePayload): Promise<CloudNode | null> {
      if (!this.canLaunchNode) {
        this.error = `Cluster cap reached: maximum ${MAX_ACTIVE_NODES} alive nodes allowed.`;
        return null;
      }

      this.actionLoading = true;
      this.error = null;

      try {
        const response = await httpClient.post<CloudNode>('nodes', {
          node_type: payload.node_type,
          is_interruptible: payload.is_interruptible,
        });
        this.nodes.unshift(response.data);
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.actionLoading = false;
      }
    },

    // DELETE /api/nodes/:node_id
    async terminateNode(nodeId: string): Promise<boolean> {
      this.actionLoading = true;
      this.error = null;

      try {
        const response = await httpClient.delete<CloudNode | void>(`nodes/${nodeId}`);

        // If backend returns the updated terminated node object, update in place; otherwise mark terminated or remove
        if (response.data && typeof response.data === 'object' && 'id' in response.data) {
          const index = this.nodes.findIndex((n) => n.id === nodeId);
          if (index !== -1) {
            this.nodes[index] = response.data;
          }
        } else {
          this.nodes = this.nodes.filter((n) => n.id !== nodeId);
        }

        if (this.selectedNode?.id === nodeId) {
          this.selectedNode = null;
        }
        return true;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return false;
      } finally {
        this.actionLoading = false;
      }
    },

    // delete all nodes
    async terminateAllNodes(): Promise<boolean> {
      this.actionLoading = true;
      this.error = null;

      try {
        await httpClient.delete('nodes/all');
        this.nodes = [];
        this.selectedNode = null;
        return true;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return false;
      } finally {
        this.actionLoading = false;
      }
    },

    clearError(): void {
      this.error = null;
    },
  },
});