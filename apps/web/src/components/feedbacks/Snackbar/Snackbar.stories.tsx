import { Toast } from "@base-ui/react/toast"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { useSnackbar } from "../../../providers/snackbar/SnackbarProvider"
import { Button } from "../../buttons/ActionButton"
import { Snackbar } from "./Snackbar"

const meta = {
  title: "Components/Feedbacks/Snackbar",
  component: Snackbar,
  decorators: [
    (Story) => (
      <Toast.Provider limit={1}>
        <Story />
      </Toast.Provider>
    ),
  ],
  render: () => {
    const { openSnackbar } = useSnackbar()
    return (
      <>
        <Button onClick={() => openSnackbar("info", "This is a message", 60000)}>
          Open snackbar
        </Button>
        <Button onClick={() => openSnackbar("error", "Could not save.", 60000)}>Show error</Button>
        <Snackbar />
      </>
    )
  },
} satisfies Meta<typeof Snackbar>

export default meta
export const Default: StoryObj<typeof meta> = {}
