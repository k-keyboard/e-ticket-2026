<script setup lang="ts">
import { normalizeAccountEmail } from '#shared/accountPolicy'

const open = defineModel<boolean>('open', { required: true })
const form = defineModel<{ email: string, confirmEmail: string }>('form', { required: true })
defineProps<{
    busy: boolean
    error: string
}>()
defineEmits<{ confirm: [] }>()

const emailRules = [
    {
        required: true,
        validator: async (_rule: unknown, value: string) => {
            try {
                normalizeAccountEmail(value)
            } catch {
                return Promise.reject('Please enter a valid email address.')
            }
        },
    },
]

const confirmEmailRules = [
    {
        required: true,
        validator: async (_rule: unknown, value: string) => {
            let confirmEmail: string
            try {
                confirmEmail = normalizeAccountEmail(value)
            } catch {
                return Promise.reject('Please confirm your email address.')
            }
            let email: string
            try {
                email = normalizeAccountEmail(form.value.email)
            } catch {
                return Promise.resolve()
            }
            if (email !== confirmEmail) {
                return Promise.reject('Email addresses do not match.')
            }
        },
    },
]
</script>

<template>
    <a-modal
        v-model:open="open"
        title="Enter Your Email to Continue"
        centered
        :footer="null"
        :mask-closable="false"
        :width="440"
        wrap-class-name="lanna-guest-modal"
    >
        <p class="guest-modal-desc">
            No account required. We will send your E-Ticket directly to this
            email after payment. Please double-check your email address—the
            organizer is not responsible for non-delivery caused by an incorrect
            email.
        </p>
        <a-alert
            v-if="error"
            type="error"
            show-icon
            :message="error"
            class="guest-modal-alert"
        />
        <a-form
            :model="form"
            layout="vertical"
            @finish="$emit('confirm')"
        >
            <a-form-item
                label="Email Address"
                name="email"
                :rules="emailRules"
            >
                <a-input
                    v-model:value="form.email"
                    type="email"
                    size="large"
                    placeholder="you@example.com"
                    autocomplete="email"
                />
            </a-form-item>
            <a-form-item
                label="Confirm Email Address"
                name="confirmEmail"
                :dependencies="['email']"
                :rules="confirmEmailRules"
            >
                <a-input
                    v-model:value="form.confirmEmail"
                    type="email"
                    size="large"
                    placeholder="Re-enter your email"
                    autocomplete="email"
                />
            </a-form-item>
            <a-button
                type="primary"
                html-type="submit"
                block
                size="large"
                :loading="busy"
                class="guest-submit-btn"
            >
                CONTINUE TO CHECKOUT
            </a-button>
        </a-form>
        <p class="guest-login-hint">
            Already have an account?
            <NuxtLink to="/login">Sign in</NuxtLink>
        </p>
    </a-modal>
</template>

<style lang="scss">
.lanna-guest-modal {
    .ant-modal-content {
        background: #0f172a;
        border: 1px solid rgba(212, 175, 55, 0.35);
        border-radius: 18px;
        padding: 28px 28px 26px;
    }
    .ant-modal-header {
        background: transparent;
        border-color: rgba(212, 175, 55, 0.2);
        margin-bottom: 14px;
    }
    .ant-modal-title,
    .ant-modal-close {
        color: #d4af37;
    }
    .ant-form-item {
        margin-bottom: 22px;
    }
    .ant-form-item-label {
        padding-bottom: 8px;
    }
    .ant-form-item-label > label {
        color: rgba(255, 255, 255, 0.85);
    }
    .ant-form-item-explain-error {
        margin-top: 6px;
        font-size: 0.825rem;
        line-height: 1.4;
    }
    .guest-modal-desc {
        color: rgba(255, 255, 255, 0.72);
        margin: 0 0 24px;
        line-height: 1.6;
    }
    .guest-modal-alert {
        margin-bottom: 20px;
    }
    .guest-submit-btn {
        margin-top: 10px;
        height: 46px;
        background: #d4af37;
        border-color: #d4af37;
        color: #020617;
        font-weight: 800;
        letter-spacing: 0.5px;
        &:hover {
            background: #fff !important;
            border-color: #fff !important;
            color: #020617 !important;
        }
    }
    .guest-login-hint {
        margin: 20px 0 0;
        text-align: center;
        color: rgba(255, 255, 255, 0.65);
        font-size: 0.875rem;
        a {
            color: #d4af37;
            font-weight: 700;
        }
    }
}
</style>
