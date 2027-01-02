import "./globals.css";
import UiSounds from "@/components/UiSounds";

export const metadata = {
  title: "Palmageddon",
  description:
    "Smash trees, dodge patrols and choose your way through twenty tiny worlds.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <UiSounds />
      </body>
    </html>
  );
}
