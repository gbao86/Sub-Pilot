import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center space-y-4">
      <div className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">404</div>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
        Page not found
      </h1>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        The page you requested does not exist.
      </p>
      <div className="pt-2">
        <Link href="/" className="btn-primary">
          Back to Quick Add
        </Link>
      </div>
    </div>
  );
}
