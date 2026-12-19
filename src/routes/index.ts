import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import NotFound from '../views/404.vue'

const routes = [
    {
        path: '/',
        name: 'Home',
        component: Home
    },
    {
        path: '/login',
        name: 'Login',
        component: () => import('../views/Login.vue')
    },
    {
        path: '/register',
        name: 'Register',
        component: () => import('../views/Register.vue')
    },
    {
        path: '/nodes',
        name: 'Nodes',
        component: () => import('../views/Nodes.vue'),
        meta: { requiresAuth: true }
    },
    {
        path: '/jobs',
        name: 'Jobs',
        component: () => import('../views/Jobs.vue'),
        meta: { requiresAuth: true }
    },
    {
        path: '/voice-chat',
        name: 'VoiceChat',
        component: () => import('../views/VoiceChatRoom.vue'),
        meta: { requiresAuth: true }
    },
    {
        path: '/voice-chat-room/:id',
        name: 'VoiceChatDetail',
        component: () => import('../views/VoiceRoomDetailView.vue'),
        meta: { requiresAuth: true }
    },
    {
        path: '/:catchAll(.*)',
        name: '404',
        component: NotFound
    }
]

const router = createRouter({
    history: createWebHistory(),
    routes
})

router.beforeEach((to) => {
    if (to.meta.requiresAuth && !localStorage.getItem('accessToken')) {
        return {
            name: 'Login',
            query: { redirect: to.fullPath }
        }
    }
})

export default router