import { AuthLoadingSkeleton } from "@/features/auth/auth-loading";

export default function ResetPasswordLoading() {
  return (
    <AuthLoadingSkeleton ariaLabel="Loading reset password" fieldCount={2} />
  );
}
