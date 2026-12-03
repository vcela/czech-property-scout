<?php
// Nastavení – zkopírujte tento soubor na config.php a vyplňte.
// config.php se do gitu neukládá (viz .gitignore) a přes web není čitelný (viz .htaccess).
return [
  'owner_email' => 'vas@email.cz',          // jediná adresa, která se může přihlásit a upravovat
  'mail_from'   => 'noreply@vase-domena.cz', // odesílatel e-mailu s odkazem pro přihlášení (adresa na doméně hostingu)
  'password'    => '',                       // heslo pro přihlášení bez e-mailu (prázdné = vypnuto); použijte dlouhé a jinde nepoužívané
  // --- týdenní hlídač a AI rozbor (naplánovaná úloha Claude) ---
  'ingest_key'    => '',                     // tajný klíč, kterým hlídač (naplánovaná úloha Claude) posílá nálezy do třídírny; aspoň 20 znaků
];
