import { onBoardUser } from "@/modules/auth/actions";
import Navbar from "@/modules/home/components/navbar";

export const dynamic = "force-dynamic";

const Layout = async ({ children }) => {
  await onBoardUser();

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <Navbar />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full bg-background bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_0%,#000_65%,transparent_100%)]"
      />
      <div className="flex-1 w-full pt-14">{children}</div>
    </div>
  );
};

export default Layout;
