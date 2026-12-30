import { AuthLoadingSkeleton } from "@/features/auth/auth-loading";

export default function LoginLoading() {
  return <AuthLoadingSkeleton ariaLabel="Loading login" fieldCount={2} />;
}
