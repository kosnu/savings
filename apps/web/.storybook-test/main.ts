import type { StorybookConfig } from "@storybook/react-vite"

const config: StorybookConfig = {
  stories: process.env.VITE_STORYBOOK_VISUAL_BROWSER
    ? [
        "../src/features/**/*.stories.@(js|jsx|mjs|ts|tsx)",
        "../src/app/routes/**/*.stories.@(js|jsx|mjs|ts|tsx)",
      ]
    : [
        "../src/app/routes/**/*.stories.tsx",
        "../src/app/Sidebar/Sidebar.stories.tsx",
        "../src/features/categories/components/CategorySettingsList/CategorySettingsList.stories.tsx",
        "../src/features/payments/createPayment/CreatePaymentModal/CreatePaymentModal.stories.tsx",
        "../src/features/payments/createPayment/FrequentPaymentSuggestions/FrequentPaymentSuggestions.stories.tsx",
        "../src/features/payments/listPayment/PaymentSearchForm/PaymentSearchForm.stories.tsx",
        "../src/features/payments/listPayment/PaymentList/PaymentList.stories.tsx",
        "../src/features/summaryByMonth/monthlySpending/MonthlySpendingChart/MonthlySpendingChart.stories.tsx",
        "../src/features/profile/profileSettings/AccountSettings/AccountSettings.stories.tsx",
        "../src/features/profile/connectedApps/ConnectedApps/ConnectedApps.stories.tsx",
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
