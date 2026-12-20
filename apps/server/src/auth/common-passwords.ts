/** Very common passwords with at least ten characters. Shorter ones are refused anyway. */
export const commonPasswords = new Set(
  `
  1234567890 12345678910 123456789a 1234567891 0123456789 0987654321 9876543210 1q2w3e4r5t
  1q2w3e4r5t6y 1qaz2wsx3edc 123qweasdzxc 123456789q q1w2e3r4t5 q1w2e3r4t5y6 qwertyuiop
  qwertyuiop123 qwerty1234 qwerty12345 qwerty123456 qwertzuiop qwertzuiopü qwertz1234 qwertz12345
  asdfghjkl1 asdfghjklö abcdefghij abcdefg123 abcd123456 abc1234567 abc123abc123 aa12345678
  a123456789 password12 password123 password1234 password12345 password123456 password2024
  password2025 password2026 passwordpassword mypassword1 thepassword newpassword p@ssw0rd123
  passw0rd123 pa55word123 passwort12 passwort123 passwort1234 passwort12345 passwort2025
  passwort2026 meinpasswort neuespasswort geheim1234 geheim12345 geheimgeheim iloveyou12
  iloveyou123 iloveyou1234 ichliebedich ichliebedich1 schatz1234 schatzschatz hallo12345
  hallo123456 hallohallo hallohallo1 hallowelt1 helloworld helloworld1 hello12345 welcome123
  welcome1234 willkommen willkommen1 willkommen123 administrator administrator1 admin12345
  admin123456 adminadmin root123456 letmein123 letmein1234 changeme123 changeme1234 default123
  test123456 testtest123 testtesttest sunshine123 princess123 football123 fussball123 fußball123
  superman123 batman1234 starwars123 pokemon123 dragon1234 monkey1234 master1234 michael123
  schalke1904 schalke04s04 borussia09 borussia1909 bayern1900 bayernmuenchen bayernmünchen
  hamburg1887 deutschland deutschland1 sommer2024 sommer2025 sommer2026 winter2024 winter2025
  winter2026 summer2025 summer2026 kochbuch123 rezepte123 rezepte1234 kirja12345 kirjakirja
  kirja123456
  `
    .trim()
    .split(/\s+/),
);
