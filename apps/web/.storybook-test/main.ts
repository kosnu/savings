import type { StorybookConfig } from "@storybook/react-vite"

const visualStories = [
  "../src/features/payments/createPayment/CreatePaymentModal/CreatePaymentModal.stories.tsx",
  "../src/features/payments/createPayment/FrequentPaymentSuggestions/FrequentPaymentSuggestions.stories.tsx",
]

const config: StorybookConfig = {
  stories: process.env.VITE_STORYBOOK_VISUAL_BROWSER
    ? visualStories
    : [
        "../src/app/routes/**/*.stories.tsx",
        "../src/app/Sidebar/Sidebar.stories.tsx",
        ...visualStories,
        "../src/features/payments/paymentDetails/AmountField/AmountField.stories.tsx",
        "../src/features/payments/paymentDetails/NoteField/NoteField.stories.tsx",
        "../src/features/payments/paymentDetails/PaymentDetailsOverlay/PaymentDetailsOverlay.stories.tsx",
      ],
  addons: ["storybook-addon-mock-date", "@storybook/addon-vitest"],
  framework: {
    name: "@storybook/react-vite",
    options: {},
  },
}

export default config
