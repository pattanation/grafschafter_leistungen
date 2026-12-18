# Grafschafter Leistungen
Interne, schlanke Web-App zur Erstellung von Leistungsnachweisen und Rechnungen für Grafschafter Alltagsservice, Inhaberin Sokayna Malki.

## Kundenverwaltung und Monatsakten

Die Anwendung besitzt einen **verschlüsselten Kunden-Tresor** im lokalen IndexedDB-Speicher des Browsers. Er ist durch eine selbstgewählte Passphrase (mindestens 12 Zeichen) geschützt. Technisch werden die gespeicherten Datensätze über **AES-256-GCM** verschlüsselt; der Schlüssel wird mithilfe von **PBKDF2-SHA-256 (310.000 Iterationen)** aus der Passphrase hergeleitet und nur während der entsperrten Sitzung im Speicher gehalten.

1. Beim ersten Öffnen Passphrase festlegen und sicher außerhalb des Geräts verwahren.
2. **Neuer Kunde** wählen, Stammdaten und ggf. einen ersten Einsatz eintragen, dann **Kunden & Monat speichern**.
3. Für denselben Kunden im nächsten Monat **+ Folgemonat** anklicken. Der vorherige Leistungsmonat bleibt unverändert gespeichert.
4. Frühere Monatsakten im Dropdown **Gespeicherte Monatsabrechnungen** erneut laden oder ändern. Nach Änderungen wird die geöffnete Kundenakte automatisch gespeichert.
5. **Backup sichern** erzeugt eine verschlüsselte `.gkbackup`-Datei. **Backup laden** kann sie auch auf einem anderen Gerät mit der zugehörigen Passphrase wiederherstellen.

**Einschränkungen:** Der Tresor ist **nur auf diesem Browserprofil und Gerät** verfügbar. Es gibt keine Cloud-Synchronisierung; ein anderer Browser benötigt den verschlüsselten Backup-Import. Bei gelöschten Browserdaten, Datenverlust oder vergessenem Passwort ist ohne funktionierendes Backup **keine Wiederherstellung** möglich. Eine Passphrase darf nicht ins GitHub-Repository oder in Vercel-Umgebungsvariablen geschrieben werden. Die App erfüllt durch diese Verschlüsselung nicht automatisch sämtliche DSGVO-Pflichten. Schutzmaßnahmen für Endgeräte und Backups bleiben erforderlich.

## Funktionen
- Rechnungstypen: Entlastungsbetrag (§ 45b SGB XI), stundenweise Verhinderungspflege (§ 39 SGB XI), Privatrechnung.
- Stammdaten der versicherten Person bzw. des Kunden und Pflegekasse, optional direkte Abrechnung mit Abtretung.
- Beliebig viele Einsätze mit Datum, Beginn, Ende, Pausen, Leistung und Notiz.
- Automatisch errechnete Einsatzminuten, Stundensumme und Rechnungsbetrag.
- Monatlicher Leistungsnachweis mit 31 Kalendertag-Spalten und Unterschriftsfeldern (A4 quer).
- Einzelrechnung mit eindeutiger manuell prüfbarer Rechnungsnummer, Steuerhinweis, IBAN (A4 hoch).
- Drucken oder über den Browser als PDF speichern.
- Verschlüsselte Kundenkartei und Monatsakten im lokalen Browserdatenspeicher, mit passphrasegeschütztem Backup/Restore.
- Import früherer einzelner JSON-Monatsdateien; kein Kundendatenbank-Backend, kein API-Endpunkt, kein Versand der Eingaben.

## Datenschutz und Zugriffe
Die App verarbeitet Formularinhalte lokal auf dem Endgerät. Nach Entsperrung können Kundenstammdaten und Monatsakten verschlüsselt in IndexedDB gespeichert werden. Die App überträgt die eingegebenen Kundendaten nicht an einen Server. Der alte Einzelmonat-Import akzeptiert unverschlüsselte JSON-Dateien aus der Vorversion; der sichere Backup-Knopf erzeugt hingegen ausschließlich verschlüsselte Backups. Gedruckte/PDF-Rechnungen und exportierte Einzelmonatsdateien können Gesundheitsdaten im Klartext enthalten und müssen geschützt werden.

Die Bereitstellung auf Vercel sollte mit Vercel Authentication/SSO oder gleichwertiger Zugriffskontrolle geschützt werden. Nicht öffentlich als Kundenportal betreiben. Das offizielle Logo wird von www.grafschafter-alltagsservice.de nachgeladen; dabei werden keine Formulardaten übertragen.

## Abrechnungsrechtlicher Hinweis
Rechnungen sind Vorlagen, keine rechtsverbindliche Feststellung der Erstattungsfähigkeit. Vor Versand sind neben Rechnungspflichtangaben insbesondere die NRW-Anerkennung, der konkrete Leistungsumfang, die Abrechnungsvollmacht/Abtretung, ggf. Genehmigung bzw. Budget bei § 39, der richtige Steuerhinweis und die kassenindividuellen Abrechnungswege zu prüfen. Ein IK berechtigt allein nicht zu jeder Abrechnung. Die Software nimmt keine automatische Prüfung oder Übermittlung an Pflegekassen vor.

## Bereitstellung
Statische HTML-, CSS- und JavaScript-Dateien. Kein Build, keine Abhängigkeiten, keine Datenbank. Bei Vercel das GitHub-Repository verbinden, Framework: Other, Root: Projektwurzel. Der Quellcode darf öffentlich sein; echte Kundendaten niemals ins Repository committen.

## Lokale Nutzung
index.html über einen lokalen statischen Webserver öffnen, z. B. \`python3 -m http.server 8000\`, und http://localhost:8000 aufrufen.

© Grafschafter Alltagsservice. Interner Verwendungszweck.

## Tests

`node --check app.js && node --check kunden.js && node --test tests/*.test.mjs`

GitHub Actions führt Syntax- und Kundentresor-Tests bei jedem Pull Request aus.

## Finanzen & Steuern
Der neue Reiter nutzt denselben lokalen, verschlüsselten Tresor und funktioniert mit vorhandenen Backups. Gespeicherte Monatsakten werden automatisch ausgewertet, zählen aber erst nach ausdrücklicher Bestätigung als tatsächlich gestellte Rechnungen. Dazu entweder in der Monatsakte „Rechnung als gestellt erfassen“ oder in Finanzen „Als gestellt erfassen“ wählen. Rechnungsnummern und Quellen werden gegen Doppelbuchungen geprüft. Gedruckte/versandte Rechnungen, die nicht als Monatsakten gespeichert wurden, können manuell erfasst werden. Die App weiß nicht, ob gedruckt oder bezahlt wurde; Zahlungen anhand der Kontoauszüge manuell erfassen (auch Teilzahlungen). Nur einen aktiven Tab pro Browser verwenden; der lokale Tresor hat keine geräteübergreifende Synchronisierung.

Die Übersicht trennt Rechnungsdatum, Leistungsmonat, tatsächliche Zahlungstage sowie betriebliche Ausgaben von privaten Versicherungen, Privatentnahmen und Einkommensteuerzahlungen. Der vorläufige Überschuss ist eine Cashflow-Näherung und keine vollständige steuerliche EÜR. Die frei einstellbare Rücklagenquote (Startwert 30 %) ist ein Planungswert, keine Steuerberechnung; insbesondere Umsatzsteuer, gemeinsame Veranlagung und steuerliche Sonderfälle müssen individuell geklärt werden. Bereits gezahlte Einkommensteuer wird separat angezeigt, nicht automatisch mit dem Rücklagenziel verrechnet. Die Jahres-CSV ist ein unverschlüsselter Arbeitsbehelf für die Steuerberatung, kein GoBD-konformes Buchungssystem oder DATEV-Format. Originalbelege, Rechnungen, eventuelle Stornobelege und Kontoauszüge müssen separat erhalten bleiben. Das verschlüsselte .gkbackup enthält auch die Finanzdaten; eine ältere Sicherung ersetzt bei Import den gesamten Tresor einschließlich Finanzdaten. Vor Import, Browserwechsel oder Löschen von Browserdaten stets ein aktuelles Backup sichern.

## Organisation: Pflegebudgets, Einsatzplanung und Belege
Der Reiter „Organisation“ ergänzt den vorhandenen verschlüsselten Tresor, ohne externe Datenbank oder Kundendatenübertragung.
- **Pflegebudgets:** bestätigten verfügbaren Betrag zum Stichtag und Zeitraum pro Kunde und Leistungsart erfassen. Bestätigte Verbräuche inklusive externer Leistungserbringer buchen, Restbetrag automatisch berechnen und Überschreitung anzeigen. § 42a ist ein gemeinsames Jahresbudget für Verhinderungs- und Kurzzeitpflege. Gesetzliche Orientierungswerte sind keine automatische Anspruchsprüfung; tatsächliche Kassenstände, Überträge und Berechtigung erfragen. Gespeicherte Monatsakten werden separat als Orientierung angezeigt, nicht ungeprüft vom Budget abgezogen.
- **Einsatzplanung:** Einzeltermine und wöchentliche Serien mit Ende (max. ein Jahr). Überschneidungen werden bei gleichem Kunden oder gleicher Einsatzkraft markiert. Tatsächlich erbrachte Termine ausdrücklich in die Monatsakte übernehmen; gestellte Rechnungen, unterschiedliche Abrechnungsarten oder unterschiedliche Einsatzkräfte werden nicht automatisch überschrieben oder vermischt. Eine bereits übernommene Planinstanz ist gegen doppelte Übernahme gesperrt. Abweichende tatsächliche Zeiten in der Monatsakte korrigieren.
- **Digitale Belege:** Foto oder PDF lokal einer vorhandenen Ausgabe zuordnen oder neue Ausgabe samt Beleg erfassen. Fotoaufnahme per Handykamera möglich. Maximal 1 MB pro Datei, 3 MB Dateikopien insgesamt, mit optionaler verkleinerter JPEG-Arbeitskopie bei größeren Fotos. Kein OCR, kein vollständiges/revisionssicheres Steuerarchiv; Originale separat unverändert aufbewahren. Belegkopien nach sicherer Ablage herunterladen und bei Bedarf entfernen, ohne die Ausgabe zu löschen.
- **Backup:** alle neuen Daten inklusive Belegkopien sind in der verschlüsselten .gkbackup-Datei enthalten. Alte Backups ohne Organisation bleiben lesbar, ersetzen beim Wiederherstellen aber den gesamten Tresor. Eine neue Versionsprüfung in der IndexedDB-Schreibtransaktion verhindert versehentliches Überschreiben durch einen veralteten Browser-Tab. Bei Konflikt neu laden, entsperren und Eingabe erneut prüfen.

## Steuern & Jahresabschluss
Der Reiter „Steuern & Jahresabschluss“ erstellt aus den vorhandenen Finanzbuchungen laufende Monatsstände (Rechnungsdatum, Zahlungsdatum, Betriebsausgaben, vorläufiger Überschuss, offene Forderungen, pauschales Rücklagenziel). Die Monatsstände werden beim Speichern des Tresors automatisch aktualisiert. Abgeschlossene Kalendermonate können nach Beleg- und Kontoabgleich manuell bestätigt werden; nachträgliche Veränderungen werden erkannt. Diese Kontrollmarkierungen sind keine unveränderbare Buchführung.

Die EÜR-Arbeitsunterlage gruppiert erfasste Betriebsausgaben und tatsächliche Zahlungseingänge und zeigt separat manuell geprüfte Einnahmen-/Ausgabenkorrekturen und eine Prognose. Sie enthält keine automatisch entschiedene Umsatzsteuerbefreiung, Abschreibung, Privatanteile, Homeoffice- oder zulässige Betriebsausgabenabgrenzung. Private Kranken-/Pflegeversicherungen, Privatentnahmen und Steuerzahlungen werden getrennt angezeigt. Keine amtliche Anlage EÜR.

Die Einkommensteuerplanung verwendet § 32a EStG 2026 (Stand 18.12.2026), das Splitting bei Zusammenveranlagung, den vereinfachten Familienleistungsausgleich (§ 31 EStG) mit manuell bestätigten Freibeträgen und Kindergeldanspruch, sowie den Solidaritätszuschlag (§§ 3, 4 SolzG). Spätere Jahre werden ausdrücklich nur als Szenario mit dem unveränderten Tarif 2026 dargestellt. Vor 2026 wird keine Tarifberechnung durchgeführt. Der Arbeitnehmer-Pauschbetrag ist vereinfacht einbezogen (bis Höhe des Lohns). Löhne, abzugsfähige Vorsorge-/Sonderausgaben, Familienangaben, gezahlte Lohnsteuer und anrechenbare Vorauszahlungen müssen anhand der entsprechenden Unterlagen eingetragen werden. Die App rechnet gebuchte Einkommensteuerzahlungen nicht automatisch einem Steuerjahr zu; ein Vorschlag darf nur nach Abgleich übernommen werden. Kirchensteuer ist manuelle Eingabe, keine gesetzliche Kirchensteuerberechnung. Berechnung enthält keine vollständige Behandlung steuerlicher Sonderfälle, Umsatzsteuer, Gewerbesteuer, Progressionsvorbehalt, Verlustvorträge, Abzugsbeschränkungen oder Steuerermäßigungen. Reservevorschlag aus berechnetem Saldo abzüglich bereits angegebener Rücklagen, nicht tatsächliche Festsetzung.

Jahresübersicht/Steuerarbeitsunterlage als CSV und druckbarer Bericht sowie Checkliste für Steuererklärung und ELSTER. Kein Versand und kein amtlicher Formularexport. Die Detail-CSV in Finanzen kann ergänzend exportiert werden. Exporte enthalten vertrauliche Finanzdaten im Klartext und sind separat sicher aufzubewahren. Alle eingetragenen Steuerprofile, Monatsstände und Kontrollmarkierungen bleiben im bestehenden lokal verschlüsselten Backup; keine echten privaten Steuerdaten im Quellcode.
