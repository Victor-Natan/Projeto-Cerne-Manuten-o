export type ActionState = {
  error?: string;
  success?: string;
  trackingToken?: string;
  requestCategory?: "cleaning" | "maintenance";
};

export type FormAction = (
  previousState: ActionState,
  formData: FormData,
) => Promise<ActionState>;
