import { MainLandmark } from "@/components/ui/skip-link";

/**
 * Shell of the development sheets (/dev/design, /dev/three/calibration): no store chrome, only the
 * one <main id="main"> the skip link jumps to. The pages render inside it.
 */
export default function DevLayout({ children }: LayoutProps<"/dev">) {
  return <MainLandmark className="flex-1">{children}</MainLandmark>;
}
