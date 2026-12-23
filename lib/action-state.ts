export type ActionState = {
  error?: string;
  success?: string;
};

export type FormAction = (
  previousState: ActionState,
  formData: FormData,
) => Promise<ActionState>;
