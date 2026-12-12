<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useAuthStore } from '../stores/auth';
import Loader from '../components/Loader.vue';

const authStore = useAuthStore();

const form = reactive({
  email: '',
  password: '',
});

const showPassword = ref(false);
const errorMessage = ref<string | null>(null);

async function handleSubmit() {
  errorMessage.value = null;

  if (!form.email.trim() || !form.password) {
    errorMessage.value = 'Please enter both your email address and password.';
    return;
  }

  const success = await authStore.loginAction({
    email: form.email.trim(),
    password: form.password,
  });

  if (!success) {
    errorMessage.value = 'Invalid credentials or server unreachable. Please try again.';
  }
}
</script>

<template>
  <div class="min-h-screen bg-surface text-ink flex flex-col">
    <!-- Centered Login Card -->
    <main class="flex-1 flex items-center justify-center px-6 py-12">
      <div class="w-full max-w-md space-y-6">
        <!-- Page Heading -->
        <div>
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-ink">
            Sign In
          </h1>
          <p class="font-body text-sm text-ink-muted mt-1">
            Access your team’s GPU queue, active nodes, and cost attribution reports.
          </p>
        </div>

        <!-- Form Card -->
        <div class="bg-surface-card border border-secondary/20 rounded-xl p-6 sm:p-8 shadow-xs">
          <!-- Inline Error Banner -->
          <div
            v-if="errorMessage"
            class="mb-5 rounded-lg bg-danger/10 border border-danger/25 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {{ errorMessage }}
          </div>

          <form @submit.prevent="handleSubmit" class="space-y-5">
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
                class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary transition-colors"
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
                  autocomplete="current-password"
                  placeholder="••••••••"
                  class="w-full rounded-lg border border-secondary/30 bg-surface px-3.5 py-2.5 pr-16 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-primary transition-colors"
                />
                <button
                  type="button"
                  @click="showPassword = !showPassword"
                  class="font-button absolute inset-y-0 right-3 text-xs font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer"
                >
                  {{ showPassword ? 'Hide' : 'Show' }}
                </button>
              </div>
            </div>

            <button
              type="submit"
              :disabled="authStore.isLoading"
              class="font-button w-full inline-flex items-center justify-center bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-xs cursor-pointer"
            >
              <Loader
                v-if="authStore.isLoading"
                variant="inline"
                size="sm"
                label="Signing in..."
              />
              <span v-else>Sign In →</span>
            </button>
          </form>
        </div>

        <!-- Bottom Switch Link -->
        <p class="text-center text-xs text-ink-muted">
          New to Northwind Labs?
          <router-link
            to="/register"
            class="font-semibold text-primary hover:text-primary-hover transition-colors"
          >
            Register an account
          </router-link>
        </p>
      </div>
    </main>
  </div>
</template>