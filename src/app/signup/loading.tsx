import { AuthLoadingSkeleton } from "@/features/auth/auth-loading";

export default function SignupLoading() {
  return <AuthLoadingSkeleton ariaLabel="Loading signup" fieldCount={3} />;
}
