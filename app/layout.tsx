import "./globals.css";

export const metadata = {
  title: "Palmageddon",
  description:
    "Smash palms, dodge patrols and keep the clock alive on six tiny planets.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
