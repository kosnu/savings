import type { Meta, StoryObj } from "@storybook/react-vite"
import { AuthError } from "@supabase/supabase-js"
import { expect, fn, spyOn, waitFor } from "storybook/test"

import type { DeletionSubmission } from "../../../../lib/accountDeletion"
import { getSupabaseClient } from "../../../../lib/supabase"
import { mockSession } from "../../../../test/data/supabaseSession"
import {
  createAccountDeletionHandlers,
  deletionAuthUserId,
  deletionRequestId,
  deletionSecret,
  deletionTimes,
} from "../../../../test/msw/handlers/accountDeletion"
import { DeletionHandoff } from "./DeletionHandoff"

const onSignedOut: () => void = fn()
const onCheckSession: () => void = fn()
const submission: DeletionSubmission = {
  receipt: { authUserId: deletionAuthUserId, requestId: deletionRequestId, secret: deletionSecret },
  result: Promise.resolve({ status: "not_confirmed" }),
}
const meta = {
  title: "Features/Profile/DeletionHandoff",
  component: DeletionHandoff,
  tags: ["visual-test"],
  args: { authUserId: deletionAuthUserId, submission, onSignedOut, onCheckSession },
  beforeEach: () => {
    const session = mockSession()
    session.user.id = deletionAuthUserId
    const auth = getSupabaseClient().auth
    const getSession = spyOn(auth, "getSession").mockResolvedValue({
      data: { session },
      error: null,
    })
    const signOut = spyOn(auth, "signOut").mockResolvedValue({ error: null })
    return () => {
      getSession.mockRestore()
      signOut.mockRestore()
    }
  },
} satisfies Meta<typeof DeletionHandoff>
export default meta
type Story = StoryObj<typeof meta>

const result = { requestId: deletionRequestId, secret: deletionSecret }

export const Accepted: Story = {
  play: async () => {
    await waitFor(async () => expect(onSignedOut).toHaveBeenCalled())
  },
  parameters: {
    msw: {
      handlers: createAccountDeletionHandlers({
        result: { ...result, result: { status: "pending", ...deletionTimes } },
      }),
    },
  },
}

export const Checking: Story = {
  decorators: [
    (Story) => (
      <>
        {import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER && (
          <style>{`
            output .rt-SpinnerLeaf {
              animation-delay: 0s !important;
              animation-direction: reverse !important;
              animation-play-state: paused !important;
            }
          `}</style>
        )}
        <Story />
      </>
    ),
  ],
  play: async ({ canvas }) => {
    await canvas.findByRole("status")
  },
  parameters: {
    msw: {
      handlers: createAccountDeletionHandlers({
        result: { ...result, result: { status: "not_confirmed" }, durationOrMode: "infinite" },
      }),
    },
  },
}

export const NotConfirmed: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("button", { name: "Recheck request" })
  },
  parameters: { msw: { handlers: createAccountDeletionHandlers() } },
}

export const OtherDevice: Story = {
  // 他端末からの完了は Checking と同じスピナー。サインアウトの呼び出しで完了を判定する。
  tags: ["!visual-test"],
  args: { submission: undefined },
  play: async () => {
    await waitFor(async () => expect(onSignedOut).toHaveBeenCalled())
  },
}

export const SignOutError: Story = {
  ...Accepted,
  play: async ({ canvas }) => {
    await canvas.findByRole("button", { name: "Retry sign-out" })
  },
  beforeEach: () => {
    spyOn(getSupabaseClient().auth, "signOut").mockResolvedValue({
      error: new AuthError("Sign-out failed"),
    })
  },
}

export const Rejected: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("alert")
  },
  args: {
    submission: {
      ...submission,
      result: Promise.resolve({ status: "rejected", reason: "unavailable" }),
    },
  },
}
export const ExplanationChanged: Story = {
  play: Rejected.play,
  args: {
    submission: {
      ...submission,
      result: Promise.resolve({ status: "rejected", reason: "explanation" }),
    },
  },
}
export const SessionError: Story = {
  play: Rejected.play,
  args: {
    submission: {
      ...submission,
      result: Promise.resolve({ status: "rejected", reason: "session" }),
    },
  },
}
