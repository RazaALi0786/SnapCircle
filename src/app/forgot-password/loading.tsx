import { AuthLoadingSkeleton } from "@/features/auth/auth-loading";

export default function ForgotPasswordLoading() {
  return (
    <AuthLoadingSkeleton ariaLabel="Loading forgot password" fieldCount={1} />
  );
}
