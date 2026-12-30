import "./globals.css";

export const metadata = {
  title: "Night Drive",
  description:
    "A two-minute desert driving challenge. Smash palms and beat your best score.",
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
