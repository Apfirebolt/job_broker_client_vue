<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useAuthStore } from '../stores/auth';
import Loader from '../components/Loader.vue';

const authStore = useAuthStore();

const form = reactive({
  username: '',
  email: '',
  password: '',
});

const showPassword = ref(false);
const errorMessage = ref<string | null>(null);

const heroImageUrl =
  'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1600&q=80';

async function handleSubmit() {
  errorMessage.value = null;

  if (!form.username.trim() || !form.email.trim() || !form.password) {
    errorMessage.value = 'Please fill in all fields to create your account.';
    return;
  }

  const success = await authStore.registerAction({
    username: form.username.trim(),
    email: form.email.trim(),
    password: form.password,
  });

  if (!success) {
    errorMessage.value = 'Registration failed. The email or username may already be taken.';
  }
}
</script>

<template>
  <div class="min-h-screen bg-surface text-ink grid lg:grid-cols-2">
    <!-- Left Column: Form -->
    <main class="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
      <!-- Centered Form Container -->
      <div class="w-full max-w-md mx-auto my-auto py-10 space-y-6">
        <div>
          <h1 class="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Create Account
          </h1>
          <p class="font-body text-sm text-ink-muted mt-1.5">
            Register to submit GPU workloads and monitor cluster costs.
          </p>
        </div>

        <!-- Form Card -->
        <div class="bg-surface-card border border-secondary/20 rounded-2xl p-6 sm:p-8 shadow-sm">
          <!-- Inline Error Banner -->
          <div
            v-if="errorMessage"
            role="alert"
            class="mb-5 flex items-start gap-2.5 rounded-lg bg-danger/10 border border-danger/25 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <svg
              class="h-4 w-4 shrink-0 mt-0.5"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z"
                clip-rule="evenodd"
              />
            </svg>
            <span>{{ errorMessage }}</span>
          </div>

          <form @submit.prevent="handleSubmit" class="space-y-5">
            <div>
              <label
                for="username"
                class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Username
              </label>
              <input
                id="username"
                v-model="form.username"
                type="text"
                required
                autocomplete="username"
                placeholder="alex_ml"
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>

            <div>
              <label
                for="email"
                class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Email Address
              </label>
              <input
                id="email"
                v-model="form.email"
                type="email"
                required
                autocomplete="email"
                placeholder="user@example.com"
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>

            <div>
              <label
                for="password"
                class="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Password
              </label>
              <div class="relative">
                <input
                  id="password"
                  v-model="form.password"
                  :type="showPassword ? 'text' : 'password'"
                  required
                  minlength="6"
                  autocomplete="new-password"
                  placeholder="••••••••"
                  class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 pr-16 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                />
                <button
                  type="button"
                  @click="showPassword = !showPassword"
                  :aria-label="showPassword ? 'Hide password' : 'Show password'"
                  class="font-button absolute inset-y-0 right-3 inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer"
                >
                  {{ showPassword ? 'Hide' : 'Show' }}
                </button>
              </div>
            </div>

            <button
              type="submit"
              :disabled="authStore.isLoading"
              class="font-button w-full inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-all shadow-xs cursor-pointer"
            >
              <Loader
                v-if="authStore.isLoading"
                variant="inline"
                size="sm"
                label="Creating account..."
              />
              <template v-else>
                <span>Create Account</span>
                <span aria-hidden="true">→</span>
              </template>
            </button>
          </form>
        </div>

        <!-- Bottom Switch Link -->
        <p class="text-center text-xs text-ink-muted">
          Already have an account?
          <router-link
            to="/login"
            class="font-semibold text-primary hover:text-primary-hover transition-colors"
          >
            Sign in instead
          </router-link>
        </p>
      </div>
    </main>

    <!-- Right Column: Visual Showcase Panel -->
    <aside class="hidden lg:block relative overflow-hidden bg-slate-950 border-l border-secondary/20">
      <img
        :src="heroImageUrl"
        alt="High-density server cluster infrastructure"
        class="absolute inset-0 h-full w-full object-cover object-center opacity-55 scale-105 transition-transform duration-700"
      />

      <!-- Gradient Overlay for Legibility -->
      <div
        class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-900/30"
      />

      <!-- Content Overlay -->
      <div class="relative h-full flex flex-col justify-end p-12 text-white">
        <div class="max-w-lg space-y-5">
          <blockquote class="space-y-2">
            <p class="font-heading text-2xl font-semibold leading-snug text-white">
              Deterministic GPU scheduling with real-time node visibility and per-job cost attribution.
            </p>
            <p class="text-sm text-slate-300 leading-relaxed">
              Monitor queue priority, inspect active VRAM allocation across H100 and A100 nodes, and export team usage breakdowns in one place.
            </p>
          </blockquote>
        </div>
      </div>
    </aside>
  </div>
</template>