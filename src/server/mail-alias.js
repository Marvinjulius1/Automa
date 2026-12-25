// Versand über Gmail mit der "Mailadresse der Halle" als Absender.
// Diese Adresse muss in Gmail unter "Senden als" bestätigt sein.
function mailSenden_(m) {
  const absender = einstellungen_().antwortAn.toLowerCase();
  if (GmailApp.getAliases().map((x) => x.toLowerCase()).indexOf(absender) < 0) throw new Error('Absender fehlt');
  GmailApp.sendEmail(m.to, m.subject, m.body, { name: m.name, replyTo: m.replyTo, from: absender });
}
