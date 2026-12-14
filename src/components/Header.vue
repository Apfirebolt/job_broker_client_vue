<script setup lang="ts">
import { ref } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const route = useRoute();
const authStore = useAuthStore();
const mobileMenuOpen = ref(false);

const navLinks = [
  { label: 'Home', to: '/' },
  { label: 'Jobs', to: '/jobs' },
  { label: 'Nodes', to: '/nodes' },
];

function isActive(path: string): boolean {
  return route.path === path;
}

console.log(authStore.authData)

async function handleLogout() {
  mobileMenuOpen.value = false;
  await authStore.logout();
}
</script>

<template>
  <header class="bg-surface-card border-b border-secondary/20 sticky top-0 z-30">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
      <!-- Brand -->
      <router-link to="/" class="flex items-center gap-2.5">
        <div
          class="h-8 w-8 rounded-lg bg-primary flex items-center justify-center text-white font-heading font-bold text-sm"
        >
          JB
        </div>
        <div class="flex items-center gap-2">
          <span class="font-heading font-bold text-base sm:text-lg text-ink">
            Northwind Jobs
          </span>
          <span
            class="hidden lg:inline-block text-[11px] font-medium px-2 py-0.5 rounded bg-surface text-ink-muted border border-secondary/20"
          >
            UTC
          </span>
        </div>
      </router-link>

      <!-- Desktop Navigation -->
      <nav class="hidden md:flex items-center gap-6 text-sm font-medium">
        <router-link
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          :class="
            isActive(link.to)
              ? 'text-primary font-semibold'
              : 'text-ink-muted hover:text-ink transition-colors'
          "
        >
          {{ link.label }}
        </router-link>
      </nav>

      <!-- Desktop Auth Actions -->
      <div class="hidden md:flex items-center gap-3">
        <template v-if="authStore.isAuthenticated">
          <div class="text-right mr-1">
            <p class="text-xs font-semibold text-ink leading-tight">
              {{ authStore.authData?.user?.username || 'Logged in user' }}
            </p>
            <p class="text-[11px] text-ink-muted">
              {{ authStore.authData?.user?.email }}
              <span v-if="authStore.userTeam"> · {{ authStore.userTeam }}</span>
            </p>
          </div>
          <button
            type="button"
            @click="handleLogout"
            class="font-button px-3.5 py-1.5 rounded-lg border border-secondary/30 text-xs font-semibold text-ink hover:bg-surface transition-colors cursor-pointer"
          >
            Logout
          </button>
        </template>

        <template v-else>
          <router-link
            to="/login"
            class="font-button text-sm font-medium text-ink-muted hover:text-ink px-3 py-1.5 transition-colors"
          >
            Sign In
          </router-link>
          <router-link
            to="/register"
            class="font-button bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors shadow-xs"
          >
            Register
          </router-link>
        </template>
      </div>

      <!-- Mobile Menu Toggle -->
      <button
        type="button"
        @click="mobileMenuOpen = !mobileMenuOpen"
        aria-label="Toggle navigation menu"
        class="md:hidden p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
      >
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path
            v-if="!mobileMenuOpen"
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M4 6h16M4 12h16M4 18h16"
          />
          <path
            v-else
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>

    <!-- Mobile Dropdown -->
    <div
      v-if="mobileMenuOpen"
      class="md:hidden bg-surface-card border-t border-secondary/15 px-4 pt-3 pb-5 space-y-3"
    >
      <nav class="flex flex-col space-y-2 text-sm font-medium">
        <router-link
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          @click="mobileMenuOpen = false"
          :class="
            isActive(link.to)
              ? 'text-primary font-semibold bg-primary/5 px-3 py-2 rounded-lg'
              : 'text-ink-muted hover:text-ink px-3 py-2 rounded-lg'
          "
        >
          {{ link.label }}
        </router-link>
      </nav>

      <div class="pt-3 border-t border-secondary/15 flex items-center justify-between px-3">
        <template v-if="authStore.isAuthenticated">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-ink truncate">
              {{ authStore.authData?.user.username || 'Logged in user' }}
            </p>
            <p class="text-[11px] text-ink-muted truncate">
              {{ authStore.authData?.user.email }}
              <span v-if="authStore.userTeam"> · {{ authStore.userTeam }}</span>
            </p>
          </div>
          <button
            type="button"
            @click="handleLogout"
            class="font-button text-xs font-semibold text-danger cursor-pointer"
          >
            Logout
          </button>
        </template>

        <template v-else>
          <router-link
            to="/login"
            @click="mobileMenuOpen = false"
            class="font-button text-sm font-medium text-ink"
          >
            Sign In
          </router-link>
          <router-link
            to="/register"
            @click="mobileMenuOpen = false"
            class="font-button bg-primary text-white text-xs font-semibold px-4 py-2 rounded-lg"
          >
            Register
          </router-link>
        </template>
      </div>
    </div>
  </header>
</template>