import "./globals.css";
import UiSounds from "@/components/UiSounds";

export const metadata = {
  title: "Wreckwood: smash trees, jump worlds",
  description:
    "Smash trees to beat the clock, outrun the cops and drive through portals into twenty tiny worlds. Free in your browser.",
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
