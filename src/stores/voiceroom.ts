import { defineStore } from 'pinia';
import { AxiosError } from 'axios';
import httpClient from '../plugins/interceptor';

export interface VoiceParticipant {
  peer_id: string;
  display_name: string;
  joined_at: string;
}

export interface VoiceRoom {
  id: string;
  name: string;
  max_participants: number;
  participant_count: number;
  participants: VoiceParticipant[];
  created_at: string;
}

export interface CreateRoomPayload {
  name: string;
  max_participants: number;
}

interface ApiErrorResponse {
  message?: string;
  detail?: string;
}

interface VoiceChatState {
  rooms: VoiceRoom[];
  activeRoom: VoiceRoom | null;
  loading: boolean;
  actionLoading: boolean;
  error: string | null;
}

export const useVoiceChatStore = defineStore('voicechat', {
  state: (): VoiceChatState => ({
    rooms: [],
    activeRoom: null,
    loading: false,
    actionLoading: false,
    error: null,
  }),

  getters: {
    totalRooms: (state): number => state.rooms.length,

    totalActiveParticipants: (state): number =>
      state.rooms.reduce((sum, room) => sum + room.participant_count, 0),

    availableRooms: (state): VoiceRoom[] =>
      state.rooms.filter((r) => r.participant_count < r.max_participants),
  },

  actions: {
    extractErrorMessage(error: unknown): string {
      if (error instanceof AxiosError) {
        const data = error.response?.data as ApiErrorResponse | undefined;
        if (data?.message) return data.message;
        if (data?.detail) return data.detail;
      }
      return 'Failed to communicate with voice chat service.';
    },

    // GET /api/voicechat/rooms
    async fetchRooms(): Promise<VoiceRoom[]> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<VoiceRoom[]>('voicechat/rooms');
        this.rooms = response.data;
        if (this.activeRoom) {
          const updated = response.data.find((r) => r.id === this.activeRoom?.id);
          this.activeRoom = updated ?? null;
        }
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return [];
      } finally {
        this.loading = false;
      }
    },

    // GET /api/voicechat/rooms/:room_id
    async fetchRoomById(roomId: string): Promise<VoiceRoom | null> {
      this.loading = true;
      this.error = null;

      try {
        const response = await httpClient.get<VoiceRoom>(`voicechat/rooms/${roomId}`);
        const room = response.data;

        const index = this.rooms.findIndex((r) => r.id === roomId);
        if (index !== -1) {
          this.rooms[index] = room;
        } else {
          this.rooms.push(room);
        }

        if (this.activeRoom?.id === roomId) {
          this.activeRoom = room;
        }

        return room;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.loading = false;
      }
    },

    // POST /api/voicechat/rooms
    async createRoom(payload: CreateRoomPayload): Promise<VoiceRoom | null> {
      this.actionLoading = true;
      this.error = null;

      try {
        const response = await httpClient.post<VoiceRoom>('voicechat/rooms', {
          name: payload.name.trim(),
          max_participants: payload.max_participants,
        });
        this.rooms.unshift(response.data);
        return response.data;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return null;
      } finally {
        this.actionLoading = false;
      }
    },

    // DELETE /api/voicechat/rooms/:room_id
    async deleteRoom(roomId: string): Promise<boolean> {
      this.actionLoading = true;
      this.error = null;

      try {
        await httpClient.delete(`voicechat/rooms/${roomId}`);
        this.rooms = this.rooms.filter((r) => r.id !== roomId);
        if (this.activeRoom?.id === roomId) {
          this.activeRoom = null;
        }
        return true;
      } catch (error) {
        this.error = this.extractErrorMessage(error);
        return false;
      } finally {
        this.actionLoading = false;
      }
    },

    setActiveRoom(room: VoiceRoom | null): void {
      this.activeRoom = room;
    },

    clearError(): void {
      this.error = null;
    },
  },
});