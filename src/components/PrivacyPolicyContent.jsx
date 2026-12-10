import {
  Box, Heading, Text, VStack, Link, List, ListItem, ListIcon,
  OrderedList, useColorModeValue,
} from "@chakra-ui/react";
import { FaCheckCircle } from "react-icons/fa";

export default function PrivacyPolicyContent() {
  const textColor = useColorModeValue("gray.700", "gray.300");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const noticeBg = useColorModeValue("gray.50", "gray.900");

  return (
    <VStack
      align="stretch"
      spacing={8}
      fontSize={{ base: "sm", md: "md" }}
      lineHeight="tall"
      color={textColor}
      sx={{
        "& h2, & a, & .chakra-list__icon": { color: "var(--rbe-red, #d30c4c)" },
        "& a": { textDecoration: "underline", overflowWrap: "anywhere" },
        "& section": { scrollMarginTop: "calc(var(--header-h, 110px) + 24px)" },
      }}
    >
      <Box bg={noticeBg} borderWidth="1px" borderColor={borderColor} borderRadius="md" p={4}>
        <Text>
          Cette politique concerne le site de RétroBus Essonne et l'application <strong>URBEX</strong>,
          y compris sa version installable (PWA) et sa distribution sur Google Play.
          Elle est accessible sans connexion.
        </Text>
        <Link href="#suppression" display="inline-flex" alignItems="center" minH="44px" mt={2} fontWeight="600">
          Demander la suppression d'un compte URBEX ou de données
        </Link>
      </Box>

      <Box as="section" id="introduction">
        <Heading as="h2" size="md" mb={3}>1. Introduction</Heading>
        <Text>
          L'association RétroBus Essonne s'engage à protéger votre vie privée. Cette politique explique comment nous collectons,
          utilisons, conservons et protégeons vos données personnelles conformément au Règlement Général sur la Protection des Données (RGPD).
        </Text>
        <Text mt={3}>
          Le responsable du traitement est l'association <strong>RétroBus Essonne</strong>, représentée par son président,
          établie en Essonne (France), RNA W912016571. Pour toute question relative à vos données, contactez{" "}
          <Link href="mailto:association.rbe@gmail.com">association.rbe@gmail.com</Link>.
          Les traitements d'URBEX dépendent des fonctionnalités utilisées et des droits d'accès de votre compte.
        </Text>
      </Box>

      <Box as="section" id="donnees">
        <Heading as="h2" size="md" mb={3}>2. Données Personnelles Collectées</Heading>
        <Text mb={3}>Selon les services que vous utilisez, nous collectons les données personnelles suivantes :</Text>
        <List spacing={3}>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Formulaire de contact :</strong> nom, email, sujet et message.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Inscription aux événements :</strong> nom, prénom, email, téléphone, participants et informations nécessaires à l'inscription.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Newsletter :</strong> email et choix d'inscription ou de désinscription.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Données de navigation :</strong> adresse IP et informations techniques de connexion ; sur le site public, pages visitées, clics, provenance de la visite, horodatage et paramètres de recherche présents dans les liens.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Compte utilisateur URBEX :</strong> identifiant, informations d'authentification, jetons de session, données de profil, matricule et rôles pour les adhérents et utilisateurs habilités.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Gestion associative :</strong> coordonnées et informations d'adhésion, disponibilités, présences, participation aux assemblées et contributions.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Données financières :</strong> coordonnées des adhérents, clients et fournisseurs, cotisations, devis, factures, notes de frais et justificatifs. Lors d'un paiement sur HelloAsso, les informations de paiement sont saisies auprès de ce prestataire.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Communications et documents :</strong> messages, courriels, demandes d'assistance, photos, signatures et fichiers que vous choisissez de transmettre.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Exploitation des véhicules :</strong> opérations, relevés, signalements et, lorsque la localisation est utilisée, coordonnées GPS précises, horodatages, vitesse et parcours.</ListItem>
        </List>
        <Heading as="h3" size="sm" mt={6} mb={3}>Autorisations de l'appareil dans URBEX</Heading>
        <Text>
          Les fonctions de conduite, de traçage ou de saisie d'opérations peuvent demander une autorisation de localisation.
          Lorsqu'un suivi est actif, des positions successives sont transmises à l'API de l'association et peuvent être consultées
          par les personnes habilitées à l'exploitation : elles ne sont pas uniquement affichées sur votre téléphone.
        </Text>
        <Text mt={3}>
          Certaines fonctions permettent de scanner un code, de prendre une photo ou de choisir un fichier.
          Les documents transmis servent au dossier concerné ; choisir un fichier ne donne pas accès à toute votre bibliothèque.
          Vous pouvez refuser ou retirer ces autorisations dans les paramètres du navigateur ou de l'appareil.
          La fonction concernée peut alors être indisponible. Retirer une autorisation n'efface pas les données déjà transmises.
        </Text>
      </Box>

      <Box as="section" id="bases-legales">
        <Heading as="h2" size="md" mb={3}>3. Base Légale du Traitement</Heading>
        <VStack align="stretch" spacing={3}>
          <Text><strong>Consentement :</strong> notamment l'inscription à la newsletter et les usages de traceurs soumis au consentement. Vous pouvez retirer ce consentement.</Text>
          <Text><strong>Exécution d'un contrat ou du service demandé :</strong> gestion de l'adhésion, du compte, des inscriptions aux événements et des prestations.</Text>
          <Text><strong>Obligations légales :</strong> respect de la législation française et européenne, notamment en matière de comptabilité.</Text>
          <Text><strong>Intérêts légitimes :</strong> organisation des activités, exploitation des véhicules, communication, assistance et sécurité des services, dans le respect de vos droits.</Text>
          <Text>L'autorisation technique d'utiliser un capteur ne constitue pas un accord général pour tout autre usage de vos données.</Text>
        </VStack>
      </Box>

      <Box as="section" id="utilisation">
        <Heading as="h2" size="md" mb={3}>4. Utilisation de Vos Données</Heading>
        <Text mb={3}>Nous utilisons vos données pour :</Text>
        <List spacing={2}>
          <ListItem><ListIcon as={FaCheckCircle} />Répondre à vos demandes de contact et d'assistance.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Gérer les inscriptions aux événements, les adhésions et les comptes URBEX.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Envoyer des informations et actualités, avec votre consentement lorsqu'il est requis.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Analyser les statistiques de visite du site public et améliorer nos services et contenus.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Organiser les activités, les plannings, le suivi des missions et les opérations sur les véhicules.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Traiter les dossiers, les échanges, les paiements et la comptabilité.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Assurer la sécurité, contrôler les accès et diagnostiquer les incidents.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} />Respecter les obligations légales.</ListItem>
        </List>
      </Box>

      <Box as="section" id="partage">
        <Heading as="h2" size="md" mb={3}>5. Partage de Vos Données</Heading>
        <VStack align="stretch" spacing={3}>
          <Text><strong>Pas de vente :</strong> nous ne vendons jamais vos données personnelles à des tiers.</Text>
          <Text><strong>Personnes habilitées :</strong> les membres et responsables autorisés de l'association accèdent aux données nécessaires à leurs missions, selon leurs droits d'accès.</Text>
          <Text><strong>Prestataires :</strong> nous pouvons partager vos données avec nos prestataires techniques d'hébergement et de messagerie, notamment Railway et Infomaniak, pour la fourniture de leurs services.</Text>
          <Text><strong>HelloAsso :</strong> ce prestataire traite les informations saisies dans ses formulaires et paiements selon sa propre politique et transmet les informations nécessaires au suivi associatif.</Text>
          <Text><strong>Polices et cartes :</strong> le chargement de Google Fonts ou de cartes OpenStreetMap transmet aux serveurs concernés l'adresse IP et des informations techniques. Les cartes demandées peuvent indiquer la zone affichée.</Text>
          <Text><strong>Publicité du site public :</strong> le site public intègre Google AdSense, qui peut traiter des identifiants en ligne, des informations sur l'appareil et les interactions publicitaires, et utiliser des cookies. Les traitements de ce prestataire sont décrits dans la <Link href="https://policies.google.com/privacy" isExternal>politique de confidentialité de Google</Link>.</Text>
          <Text><strong>Partenaires :</strong> certaines informations nécessaires à une activité peuvent être partagées avec les partenaires concernés, lorsque ce partage est justifié et porté à votre connaissance.</Text>
          <Text><strong>Obligations légales :</strong> nous pouvons divulguer vos données si exigé par la loi.</Text>
          <Text>
            <strong>Transferts internationaux :</strong> certains prestataires peuvent traiter des données en dehors de l'Union européenne.
            Les garanties applicables dépendent de la prestation : décision d'adéquation ou garanties contractuelles appropriées lorsqu'elles sont requises.
            Vous pouvez nous contacter pour obtenir des précisions sur les destinataires et garanties concernant vos données.
          </Text>
        </VStack>
      </Box>

      <Box as="section" id="conservation">
        <Heading as="h2" size="md" mb={3}>6. Durée de Conservation</Heading>
        <VStack align="stretch" spacing={3}>
          <Text><strong>Formulaires de contact :</strong> 3 ans maximum.</Text>
          <Text><strong>Inscriptions aux événements du site public :</strong> durée de l'événement + 1 an.</Text>
          <Text><strong>Newsletter :</strong> jusqu'à désinscription. Les informations nécessaires pour respecter une opposition peuvent être conservées à cette seule fin.</Text>
          <Text><strong>Données de navigation :</strong> 13 mois maximum.</Text>
          <Text><strong>Compte URBEX et adhésion :</strong> pendant la relation associative et l'utilisation du compte, puis pour le traitement des opérations restant à régler ou les obligations applicables.</Text>
          <Text><strong>Pièces comptables :</strong> 10 ans lorsque la conservation légale comptable s'applique, y compris si le compte est supprimé.</Text>
          <Text><strong>Positions GPS, parcours, fichiers et journaux techniques :</strong> pendant la période nécessaire au suivi de la mission ou du dossier, à la gestion d'un incident ou à une obligation applicable. La durée dépend de la finalité du document ou du relevé ; contactez-nous pour connaître celle applicable à vos données.</Text>
          <Text>Les données qui ne sont plus nécessaires doivent être supprimées ou anonymisées. Une conservation justifiée par une obligation légale ou un litige est limitée aux données et à la durée nécessaires.</Text>
        </VStack>
      </Box>

      <Box as="section" id="droits">
        <Heading as="h2" size="md" mb={3}>7. Vos Droits RGPD</Heading>
        <Text mb={3}>Dans les conditions prévues par le RGPD, vous disposez des droits suivants :</Text>
        <List spacing={2}>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Droit d'accès :</strong> obtenir une copie de vos données.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Droit de rectification :</strong> corriger vos données inexactes.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Droit à l'oubli :</strong> demander la suppression de vos données.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Droit à la limitation :</strong> limiter le traitement de vos données.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Droit à la portabilité :</strong> récupérer vos données dans un format courant.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Droit d'opposition :</strong> vous opposer au traitement de vos données.</ListItem>
          <ListItem><ListIcon as={FaCheckCircle} /><strong>Retrait du consentement :</strong> retirer votre accord pour les traitements fondés sur celui-ci, sans remettre en cause les traitements déjà effectués légalement.</ListItem>
        </List>
      </Box>

      <Box as="section" id="suppression">
        <Heading as="h2" size="md" mb={3}>8. Comment Exercer Vos Droits</Heading>
        <Text>
          Pour exercer l'un de ces droits, veuillez nous contacter à :{" "}
          <Link href="mailto:association.rbe@gmail.com">association.rbe@gmail.com</Link>.
          Vous n'avez pas besoin de vous connecter à URBEX pour faire une demande.
        </Text>
        <Heading as="h3" size="sm" mt={6} mb={3}>Suppression du compte URBEX et des données associées</Heading>
        <OrderedList spacing={3} pl={2}>
          <ListItem>Envoyez un email à <Link href="mailto:association.rbe@gmail.com?subject=Suppression%20du%20compte%20URBEX">association.rbe@gmail.com avec l'objet « Suppression du compte URBEX »</Link>.</ListItem>
          <ListItem>Indiquez l'identifiant ou l'adresse email du compte et précisez si vous souhaitez supprimer tout le compte ou certaines données. N'envoyez jamais votre mot de passe.</ListItem>
          <ListItem>L'association vérifie la demande et vous informe de son traitement. En cas de doute raisonnable, des informations complémentaires strictement nécessaires à la vérification de votre identité peuvent être demandées.</ListItem>
        </OrderedList>
        <Text mt={3}>
          La demande concerne la suppression du compte et des données personnelles associées, pas seulement la suspension de l'accès.
          Les données à conserver pour une obligation légale, une opération restant à régler ou la défense de droits peuvent être exclues de l'effacement ;
          les catégories concernées et la justification vous sont précisées. Elles ne doivent pas être réutilisées pour d'autres finalités incompatibles.
        </Text>
        <Text mt={3}>
          La déconnexion, la désinstallation de l'application ou l'effacement du cache de votre téléphone ne suppriment pas les données conservées par l'association.
          Vous pouvez également demander la suppression de données transmises sur le site public sans disposer de compte URBEX.
        </Text>
        <Text mt={3}>
          Une réponse doit vous être apportée dans un délai d'un mois après réception de votre demande.
          Ce délai peut être prolongé de deux mois en cas de complexité ou de nombreuses demandes ;
          vous en êtes informé dans le premier mois, avec les raisons du report.
        </Text>
      </Box>

      <Box as="section" id="securite">
        <Heading as="h2" size="md" mb={3}>9. Sécurité des Données</Heading>
        <VStack align="stretch" spacing={3}>
          <Text>Nous mettons en place des mesures de sécurité appropriées pour protéger vos données contre l'accès non autorisé, la modification ou la suppression.</Text>
          <Text>Les échanges avec le service en production utilisent HTTPS. L'accès aux fonctions internes d'URBEX repose sur l'authentification et des contrôles de rôles et permissions.</Text>
          <Text>Cependant, aucun système n'est absolument sécurisé. Nous encourageons les utilisateurs à protéger leurs mots de passe, verrouiller leurs appareils et nous signaler toute activité suspecte.</Text>
        </VStack>
      </Box>

      <Box as="section" id="cookies">
        <Heading as="h2" size="md" mb={3}>10. Cookies et Technologies Similaires</Heading>
        <VStack align="stretch" spacing={3}>
          <Text>Notre site utilise des cookies et technologies similaires pour améliorer votre expérience utilisateur et analyser le trafic.</Text>
          <Text>URBEX utilise le stockage du navigateur pour les informations de session et les préférences. Son service worker peut mettre en cache des pages et ressources pour le fonctionnement de la PWA. Ces données restent sur l'appareil jusqu'à leur remplacement, expiration ou effacement selon le mécanisme concerné.</Text>
          <Text>Le site public utilise aussi un stockage de session pour le suivi des visites. Les services tiers, notamment publicitaires, peuvent utiliser leurs propres traceurs.</Text>
          <Text>Vous pouvez gérer les cookies et les autorisations dans les paramètres de votre navigateur et, lorsqu'ils sont proposés, les outils de choix du prestataire. Refuser certains stockages peut affecter les fonctionnalités qui en dépendent. Les usages soumis au consentement nécessitent un choix préalable ; cette politique ne remplace pas ce choix.</Text>
        </VStack>
      </Box>

      <Box as="section" id="contact">
        <Heading as="h2" size="md" mb={3}>11. Contact et Plaintes</Heading>
        <VStack align="stretch" spacing={3}>
          <Text>Pour toute question concernant cette politique RGPD, veuillez nous contacter : <Link href="mailto:association.rbe@gmail.com">association.rbe@gmail.com</Link>.</Text>
          <Text>Si vous estimez que vos droits ne sont pas respectés, vous pouvez déposer une plainte auprès de la CNIL (Commission Nationale de l'Informatique et des Libertés) : <Link href="https://www.cnil.fr/fr/plaintes" isExternal>www.cnil.fr</Link>.</Text>
        </VStack>
      </Box>

      <Box borderTopWidth="1px" borderColor={borderColor} pt={4}>
        <Text fontSize="sm">
          Cette politique peut être modifiée pour refléter les évolutions de nos services et de la réglementation.
          Les modifications seront publiées sur cette page avec une nouvelle date de mise à jour.
          La version de référence est disponible sur <Link href="https://www.association-rbe.fr/rgpd">association-rbe.fr/rgpd</Link> et une copie est accessible dans URBEX.
        </Text>
      </Box>
    </VStack>
  );
}
