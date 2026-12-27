/**
 * Fixture corpus shared by every scenario. Documents carry only decided copy;
 * gate states live in content/fixtures/scenarios/*.ts. #22 delivered the
 * domain index and the three published domain pages (CDC trame, DEV-006
 * omissions; CFO/CFA and postes de transformation are prestations, not
 * domains). #23 delivered the homepage trame (hero typographic fallback,
 * intro, domain blocks, repères, réalisations teaser, engagements, contact
 * CTA). #24 delivered the credentials-led Réalisations page (références sur
 * demande, qualification position, method; no cards at launch) and the
 * named-case-study family `/realisations/{slug}`, whose public presence is the
 * Publication decision's answer (ADR-0008); its page block set is hero, intro,
 * domaines, credentials, sections, steps and contact-cta (the
 * qualifications section is structural and code-owned, never a block). #25
 * delivered the À propos page (identity, perimeter,
 * mission/vision/values, compliance). #26 delivered the email-first Contact
 * page (no channel block, no form). #27 delivered the Carrières
 * page document (hero and culture intro only: openings are the jobs records
 * below, never page blocks) and the job records the openings seam filters. #28
 * delivers the two legal utility pages: their identity block and approved copy
 * are code-owned in lib/legal/ (never CMS-editable), so their page documents
 * only register the route for the sitemap and the gate, with no blocks, title
 * or description. #29 embeds Payload 3 as the CMS behind the same content
 * seam: the fixture corpus stays the default source and is unchanged; only the
 * provider behind `CONTENT_SOURCE=cms` is new, with its admin (`/admin`),
 * collections, roles and media rights.
 */
import type { FixtureCorpus } from "@/lib/content/model"

export default {
  pages: {
    accueil: {
      title: "Éclairage, énergie & électrotechnique",
      description:
        "HAY2010, entreprise d’éclairage, d’énergie et d’électrotechnique à Rabat. Plus de 10 ans d’expérience au service des infrastructures et du développement.",
      blocks: [
        {
          kind: "hero",
          headline: "Éclairage, énergie & électrotechnique",
          tagline:
            "Des solutions techniques au service des infrastructures et du développement.",
          links: [
            {
              label: "Découvrir nos réalisations",
              href: "/realisations",
            },
            {
              label: "Contacter notre équipe",
              href: "/contact",
            },
            {
              // Raw fixture link to an always-non-public rubrique: the
              // Publication reader must strip it before rendering (#203/#205).
              // The CMS seed maps only the first two hero actions, so this
              // raw link stays fixture-only and never changes the rendered
              // HTML or CMS parity.
              label: "Références et partenaires",
              href: "/references-et-partenaires",
            },
          ],
        },
        {
          kind: "intro",
          paragraphs: [
            "Entreprise marocaine, HAY2010 intervient dans les domaines de l’électricité, de l’éclairage, de l’énergie et des équipements techniques. Forte de plus de dix ans d’expérience, elle accompagne ses clients dans la réalisation de projets publics, industriels et privés, avec une approche fondée sur la qualité d’exécution, la fiabilité des solutions et le respect des engagements.",
            "De l’étude à la réalisation, l’entreprise mobilise ses compétences techniques et ses moyens opérationnels pour apporter des solutions adaptées aux exigences de chaque projet.",
          ],
        },
        {
          kind: "domaines",
          title: "Nos expertises",
        },
        {
          kind: "reperes",
          items: [
            {
              label: "Expérience",
              value: "Plus de 10 ans d’expérience",
            },
            {
              label: "Base",
              value: "Rabat — Maroc",
            },
            {
              label: "Métier",
              value: "Éclairage public",
            },
            {
              label: "Métier",
              value: "Réseaux HTA/MT & MT/BT",
            },
            {
              label: "Métier",
              value: "Postes de transformation",
            },
            {
              label: "Métier",
              value: "CFO/CFA",
            },
          ],
        },
        {
          kind: "credentials",
          statement: "Références sur demande.",
          body: "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage.",
          items: [],
          link: {
            label: "Voir nos réalisations",
            href: "/realisations",
          },
        },
        {
          kind: "engagements",
          items: [
            {
              title: "Fiabilité",
              body: "Des solutions adaptées et un suivi sérieux des engagements.",
            },
            {
              title: "Qualité",
              body: "Une attention portée à la conformité et à la qualité d’exécution.",
            },
            {
              title: "Engagement",
              body: "Une relation de proximité avec les clients et partenaires.",
            },
            {
              title: "Sécurité",
              body: "La prévention des risques et le respect des exigences de chantier.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet d’électricité, d’éclairage ou d’énergie ?",
          body: "L’équipe HAY2010 est à votre écoute pour étudier votre demande et vous orienter vers l’interlocuteur approprié.",
          link: {
            label: "Contacter notre équipe",
            href: "/contact",
          },
        },
      ],
    },
    "a-propos": {
      title: "Une expérience construite sur le terrain",
      description:
        "HAY2010, entreprise marocaine d’électricité, d’éclairage, d’énergie et d’équipements techniques. Plus de 10 ans d’expérience pour les projets publics et privés.",
      blocks: [
        {
          kind: "intro",
          paragraphs: [
            "HAY2010 est une entreprise marocaine spécialisée dans les travaux d’électricité, l’éclairage, l’énergie et les équipements techniques. Au fil de son développement, l’entreprise a élargi ses domaines d’intervention et consolidé son savoir-faire au service de projets publics, industriels et privés.",
            "Grâce à son expérience et à la diversité de ses compétences, HAY2010 accompagne ses clients à différentes étapes de leurs projets, depuis l’étude et la préparation technique jusqu’à la réalisation, la mise en service, la maintenance et la rénovation des installations, selon la nature des prestations confiées.",
            "HAY2010 met son expérience, ses compétences techniques et ses moyens opérationnels au service des projets d’électricité, d’éclairage et d’équipements énergétiques. En accompagnant ses clients de la préparation technique à la réalisation des installations, l’entreprise vise à apporter des réponses adaptées aux contraintes de chaque projet et à construire des relations professionnelles durables.",
          ],
        },
        {
          kind: "sections",
          title: "Mission, vision et valeurs",
          items: [
            {
              title: "Notre mission",
              body: "Concevoir et mettre en œuvre des solutions électriques, d’éclairage et énergétiques adaptées aux besoins de nos clients, en recherchant le juste équilibre entre performance technique, qualité d’exécution, sécurité et maîtrise des coûts.",
            },
            {
              title: "Notre vision",
              body: "Poursuivre le développement de HAY2010 en renforçant ses compétences, ses moyens et ses partenariats, afin d’accompagner des projets d’infrastructures et d’équipements techniques toujours plus diversifiés.",
            },
            {
              title: "Nos valeurs",
              body: "Fiabilité : des solutions adaptées et un suivi sérieux des engagements. Qualité : une attention portée à la conformité et à la qualité d’exécution. Engagement : une relation de proximité avec les clients et partenaires. Sécurité : la prévention des risques et le respect des exigences de chantier.",
            },
          ],
        },
        {
          kind: "sections",
          title: "Notre approche",
          items: [
            {
              title: "Préparation et coordination",
              body: "Chaque projet est abordé en tenant compte de son contexte, de ses contraintes techniques et des attentes du maître d’ouvrage. HAY2010 privilégie une préparation rigoureuse, une coordination adaptée des intervenants et un suivi des travaux jusqu’à leur achèvement.",
            },
          ],
        },
        {
          kind: "sections",
          title: "Organisation et équipe",
          items: [
            {
              title: "Compétences mobilisées",
              body: "Les projets mobilisent, selon leur nature, des compétences en ingénierie et études, gestion de projet, conduite de travaux, métrés, dessin technique, interventions spécialisées et encadrement administratif.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet d’électricité, d’éclairage ou d’énergie ?",
          body: "L’équipe HAY2010 est à votre écoute pour étudier votre demande et vous orienter vers l’interlocuteur approprié.",
          link: {
            label: "Contacter notre équipe",
            href: "/contact",
          },
        },
      ],
    },
    "domaines-activite": {
      title: "Nos domaines d’activité",
      description:
        "Les six expertises de HAY2010 : électricité & réseaux, éclairage, énergies renouvelables, fourniture, froid & climatisation et maintenance.",
      blocks: [
        {
          kind: "intro",
          paragraphs: [
            "HAY2010 intervient dans les domaines de l’électricité, de l’éclairage, de l’énergie et des équipements techniques. L’entreprise accompagne les acteurs publics et privés dans leurs projets, de l’étude à la réalisation.",
            "Chaque domaine dispose de sa propre page : présentation, prestations, méthode d’intervention et contact.",
          ],
        },
        {
          kind: "domaines",
        },
      ],
    },
    realisations: {
      title: "Nos réalisations",
      description:
        "Les réalisations de HAY2010 en électricité, éclairage et solutions énergétiques : des projets documentés, leur contexte et les interventions de l’entreprise.",
      blocks: [
        {
          kind: "hero",
          headline: "Références sur demande.",
          links: [
            {
              label: "Demander nos références",
              href: "mailto:contact@hay2010.ma?subject=Demande%20de%20r%C3%A9f%C3%A9rences",
            },
            {
              label: "Découvrir nos domaines d’activité",
              href: "/domaines-activite",
            },
          ],
        },
        {
          kind: "intro",
          paragraphs: [
            "À travers ses projets, HAY2010 met en œuvre ses compétences dans les domaines de l’électricité, de l’éclairage et des solutions énergétiques. Chaque réalisation mobilise des ressources et des savoir-faire adaptés à son contexte, avec une attention particulière portée à la qualité d’exécution, à la coordination des interventions et au respect des exigences du projet.",
            "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage.",
          ],
          link: {
            label: "Nos domaines d’activité",
            href: "/domaines-activite",
          },
        },
        {
          kind: "domaines",
          title: "Ce que nous réalisons",
        },
        {
          kind: "credentials",
          title: "Références",
          statement: "Références sur demande.",
          body: "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage.",
          items: [
            {
              label: "Objet et domaine",
              description:
                "L’objet des travaux réalisés et le domaine d’activité concerné.",
            },
            {
              label: "Localisation et année",
              description: "La localisation et l’année de réalisation ou de contrat.",
            },
            {
              label: "Contexte et interventions",
              description:
                "Le contexte du projet et les prestations exécutées par HAY2010.",
            },
            {
              label: "Résultat et données publiables",
              description:
                "Le résultat obtenu et les données techniques autorisées à la publication.",
            },
          ],
          link: {
            label: "Demander nos références",
            href: "mailto:contact@hay2010.ma?subject=Demande%20de%20r%C3%A9f%C3%A9rences",
          },
        },
        {
          kind: "sections",
          title: "Comment un projet est documenté",
          items: [
            {
              title: "Nom du maître d’ouvrage",
              body: "Le nom d’un client ne figure sur le site qu’après son autorisation écrite.",
            },
            {
              title: "Photographies",
              body: "Une photographie de chantier n’est publiée qu’avec l’autorisation écrite du site et les droits du photographe. Toute personne identifiable fait l’objet d’une autorisation propre.",
            },
            {
              title: "Témoignages",
              body: "Un témoignage n’est publié qu’avec l’accord écrit de son auteur, sur un texte qu’il a approuvé.",
            },
            {
              title: "Fiche détaillée",
              body: "Un projet ne dispose d’une fiche détaillée qu’une fois ces autorisations réunies.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet d’électricité, d’éclairage ou d’énergie ?",
          body: "Écrivez-nous pour présenter votre projet ou demander nos références.",
          link: {
            label: "Contacter notre équipe",
            href: "/contact",
          },
        },
      ],
    },
    contact: {
      title: "Contact",
      description:
        "Contactez HAY2010 à Rabat : électricité, éclairage, énergies renouvelables, froid & climatisation et maintenance. Écrivez-nous par e-mail.",
      blocks: [
        {
          kind: "intro",
          paragraphs: [
            "Vous avez un projet ou souhaitez obtenir des informations sur nos prestations ? L’équipe HAY2010 est à votre écoute pour étudier votre demande et vous orienter vers l’interlocuteur approprié.",
            "Décrivez votre besoin par e-mail : notre équipe pourra revenir vers vous sur la base des informations communiquées. Le site ne comporte pas de formulaire ; votre message part de votre logiciel de messagerie vers contact@hay2010.ma et n’est pas enregistré par le site.",
          ],
        },
        {
          kind: "contact-cta",
          title: "Écrivez-nous",
          body: "Un e-mail suffit pour démarrer un échange. Le bouton ouvre votre logiciel de messagerie avec l’adresse de contact déjà renseignée ; l’adresse reste lisible et sélectionnable comme texte.",
        },
        {
          kind: "sections",
          title: "Ce que votre e-mail doit contenir",
          items: [
            {
              title: "Vos coordonnées",
              body: "Nom et prénom, société ou organisme, fonction, adresse e-mail et numéro de téléphone.",
            },
            {
              title: "Objet et domaine",
              body: "Objet de la demande et domaine d’activité concerné.",
            },
            {
              title: "Localisation et besoin",
              body: "Localisation du projet et description du besoin.",
            },
            {
              title: "Les documents utiles",
              body: "Pièce jointe facultative : cahier des charges, plans ou document technique. N’envoyez ni pièce d’identité ni donnée sensible.",
            },
          ],
        },
        {
          kind: "steps",
          title: "Ce qui se passe ensuite",
          items: [
            {
              title: "Vous nous écrivez",
              body: "Votre message part de votre logiciel de messagerie vers l’adresse de contact ; aucun formulaire ne s’interpose.",
            },
            {
              title: "Nous lisons votre demande",
              body: "Le message est reçu dans la boîte de contact, consultée par les services concernés.",
            },
            {
              title: "Nous vous répondons par e-mail",
              body: "Nous revenons vers vous par le même canal, avec les éléments utiles à votre demande.",
            },
          ],
        },
      ],
    },
    "mentions-legales": {
      blocks: [],
    },
    "politique-de-confidentialite": {
      blocks: [],
    },
    carrieres: {
      title: "Carrières",
      blocks: [
        {
          kind: "hero",
          headline: "Carrières",
          tagline:
            "Les métiers de l’électricité, de l’éclairage et de l’énergie.",
          links: [],
        },
        {
          kind: "intro",
          paragraphs: [
            "Forte de plus de 10 ans d’expérience, HAY2010 intervient dans les domaines de l’électricité, de l’éclairage, de l’énergie et des équipements techniques, auprès des acteurs publics et privés.",
            "Les projets mobilisent, selon leur nature, des compétences en ingénierie et études, gestion de projet, conduite de travaux, métrés, dessin technique, interventions spécialisées et encadrement administratif.",
          ],
        },
      ],
    },
  },
  domains: [
    {
      slug: "electricite-reseaux",
      title: "Électricité & réseaux",
      summary:
        "Études et réalisation d’infrastructures électriques HTA/BT, postes de transformation et installations CFO/CFA.",
      description:
        "HAY2010 étudie et réalise les infrastructures électriques HTA/BT, les réseaux de distribution, les postes de transformation et les installations CFO/CFA.",
      blocks: [
        {
          // Raw fixture link to an always-non-public rubrique: the Publication
          // reader must strip it before rendering (#203/#206). The Domaine
          // renderer does not render a hero block and the CMS seed does not map
          // this block, so the visible HTML and CMS parity stay unchanged.
          kind: "hero",
          headline: "Électricité & réseaux",
          links: [
            { label: "Nous contacter", href: "/contact" },
            {
              label: "Références et partenaires",
              href: "/references-et-partenaires",
            },
          ],
        },
        {
          kind: "presentation",
          title: "Présentation",
          paragraphs: [
            "HAY2010 intervient dans l’étude et la réalisation d’infrastructures électriques HTA/BT destinées aux projets publics, industriels et privés. Ses interventions peuvent couvrir les réseaux de distribution, les lignes électriques, les postes de transformation ainsi que les installations de courants forts et de courants faibles, selon le périmètre des marchés confiés.",
          ],
        },
        {
          kind: "prestations",
          title: "Prestations",
          items: [
            { label: "Réseaux HTA et BT" },
            { label: "Postes de transformation" },
            { label: "Réseaux de distribution et raccordements" },
            { label: "Installations CFO/CFA" },
          ],
        },
        {
          kind: "methods",
          title: "Méthode d’intervention",
          items: [
            {
              title: "Étude et réalisation",
              body: "Études et réalisation d’infrastructures électriques HTA/BT, selon le périmètre des marchés confiés.",
            },
            {
              title: "Réseaux et postes",
              body: "Réseaux de distribution, lignes électriques et postes de transformation.",
            },
            {
              title: "Courants forts et courants faibles",
              body: "Installations CFO/CFA intégrées aux projets.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet d’électricité ou de réseaux ?",
          body: "Décrivez votre besoin ; nous vous répondrons par e-mail.",
          link: { label: "Nous contacter", href: "/contact" },
        },
      ],
    },
    {
      slug: "eclairage",
      title: "Éclairage",
      summary:
        "Éclairage public, urbain, architectural et sportif : études, installation, rénovation et maintenance.",
      description:
        "HAY2010 met en œuvre des solutions d’éclairage public, urbain, architectural et sportif, des études photométriques à l’installation et à la maintenance.",
      blocks: [
        {
          kind: "presentation",
          title: "Présentation",
          paragraphs: [
            "HAY2010 développe et met en œuvre des solutions d’éclairage adaptées aux usages et aux environnements. Son domaine d’intervention couvre l’éclairage public, urbain, architectural et sportif, depuis les études photométriques jusqu’à l’installation, la rénovation et la maintenance des équipements.",
          ],
        },
        {
          kind: "prestations",
          title: "Prestations",
          items: [
            { label: "Éclairage public et voirie" },
            { label: "Éclairage urbain et architectural" },
            { label: "Éclairage sportif" },
            { label: "Études photométriques, installation et rénovation" },
          ],
        },
        {
          kind: "methods",
          title: "Méthode d’intervention",
          items: [
            {
              title: "Études photométriques",
              body: "Des études adaptées aux usages et aux environnements concernés.",
            },
            {
              title: "Installation",
              body: "Mise en œuvre des équipements d’éclairage.",
            },
            {
              title: "Rénovation et maintenance",
              body: "Rénovation et maintenance des installations d’éclairage.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet d’éclairage ?",
          body: "Décrivez votre besoin ; nous vous répondrons par e-mail.",
          link: { label: "Nous contacter", href: "/contact" },
        },
      ],
    },
    {
      slug: "energies-renouvelables",
      title: "Énergies renouvelables",
      summary:
        "Installations photovoltaïques, lampadaires solaires, chauffe-eau solaires et solutions d’efficacité énergétique.",
      description:
        "HAY2010 propose des installations photovoltaïques, des lampadaires et chauffe-eau solaires et des solutions d’efficacité énergétique adaptées au site.",
      blocks: [
        {
          kind: "presentation",
          title: "Présentation",
          paragraphs: [
            "HAY2010 propose des solutions énergétiques intégrant notamment les installations photovoltaïques, les lampadaires solaires et les équipements contribuant à l’efficacité énergétique. Les solutions sont étudiées en fonction des besoins du site, des contraintes d’exploitation et des objectifs de performance.",
          ],
        },
        {
          kind: "prestations",
          title: "Prestations",
          items: [
            { label: "Installations photovoltaïques" },
            { label: "Lampadaires solaires" },
            { label: "Chauffe-eau solaires" },
            { label: "Solutions d’efficacité énergétique" },
          ],
        },
        {
          kind: "methods",
          title: "Méthode d’intervention",
          items: [
            {
              title: "Étude selon le site",
              body: "Les solutions sont étudiées en fonction des besoins du site, des contraintes d’exploitation et des objectifs de performance.",
            },
            {
              title: "Intégration des équipements",
              body: "Installations photovoltaïques, lampadaires solaires et équipements d’efficacité énergétique.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet d’énergie renouvelable ?",
          body: "Décrivez votre besoin ; nous vous répondrons par e-mail.",
          link: { label: "Nous contacter", href: "/contact" },
        },
      ],
    },
    {
      slug: "fourniture-integration-solutions-techniques",
      title: "Fourniture & intégration de solutions techniques",
      summary:
        "Sélection, fourniture et intégration de luminaires, d’équipements électriques et de solutions techniques.",
      description:
        "HAY2010 accompagne le choix et l’intégration d’équipements techniques : luminaires, matériel électrique, équipements solaires et conseil technique.",
      blocks: [
        {
          kind: "presentation",
          title: "Présentation",
          paragraphs: [
            "HAY2010 accompagne ses clients dans le choix et l’intégration d’équipements techniques adaptés aux exigences de leurs projets. L’offre peut inclure des luminaires, du matériel électrique, des équipements photovoltaïques, des chauffe-eau solaires et des produits associés, avec un accompagnement technique au choix des solutions.",
          ],
        },
        {
          kind: "prestations",
          title: "Prestations",
          items: [
            { label: "Luminaires et équipements d’éclairage" },
            { label: "Matériel électrique et appareillage" },
            { label: "Équipements photovoltaïques et solaires" },
            { label: "Conseil technique et intégration" },
          ],
        },
        {
          kind: "methods",
          title: "Méthode d’intervention",
          items: [
            {
              title: "Sélection et conseil technique",
              body: "Accompagnement technique au choix des solutions adaptées aux exigences du projet.",
            },
            {
              title: "Fourniture et intégration",
              body: "Fourniture et intégration de luminaires, de matériel électrique et d’équipements solaires.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un besoin en équipements techniques ?",
          body: "Décrivez votre besoin ; nous vous répondrons par e-mail.",
          link: { label: "Nous contacter", href: "/contact" },
        },
      ],
    },
    {
      slug: "froid-climatisation",
      title: "Froid & climatisation",
      summary:
        "Solutions de climatisation tertiaire et industrielle et froid commercial : étude, mise en œuvre, mise en service et suivi.",
      description:
        "HAY2010 intervient en climatisation tertiaire et industrielle et en froid commercial : étude, mise en œuvre, mise en service et suivi des installations.",
      blocks: [
        {
          kind: "presentation",
          title: "Présentation",
          paragraphs: [
            "HAY2010 intervient dans les solutions de climatisation pour les environnements tertiaires et industriels ainsi que dans le froid commercial. Les prestations peuvent comprendre l’étude, la mise en œuvre, la mise en service et le suivi des installations, en fonction des compétences et qualifications mobilisées pour chaque projet.",
          ],
        },
        {
          kind: "prestations",
          title: "Prestations",
          items: [
            { label: "Climatisation tertiaire" },
            { label: "Climatisation industrielle" },
            { label: "Froid commercial" },
            { label: "Mise en service et suivi des installations" },
          ],
        },
        {
          kind: "methods",
          title: "Méthode d’intervention",
          items: [
            {
              title: "Étude et mise en œuvre",
              body: "Étude et mise en œuvre des solutions de climatisation et de froid commercial.",
            },
            {
              title: "Mise en service et suivi",
              body: "Mise en service et suivi des installations, selon les compétences et qualifications mobilisées pour chaque projet.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un projet de climatisation ou de froid ?",
          body: "Décrivez votre besoin ; nous vous répondrons par e-mail.",
          link: { label: "Nous contacter", href: "/contact" },
        },
      ],
    },
    {
      slug: "maintenance-renovation",
      title: "Maintenance & rénovation",
      summary:
        "Maintenance préventive et curative, rénovation, modernisation et mise en conformité des installations.",
      description:
        "HAY2010 assure la maintenance préventive et curative, la rénovation, la modernisation et la mise en conformité des installations électriques et techniques.",
      blocks: [
        {
          kind: "presentation",
          title: "Présentation",
          paragraphs: [
            "HAY2010 accompagne ses clients dans la continuité et l’amélioration de leurs installations. Les interventions de maintenance préventive et curative, de rénovation, de modernisation et de mise en conformité visent à préserver la sécurité, la disponibilité et la durabilité des équipements.",
          ],
        },
        {
          kind: "prestations",
          title: "Prestations",
          items: [
            { label: "Maintenance préventive et curative" },
            { label: "Rénovation et modernisation" },
            { label: "Mise en conformité" },
            { label: "Amélioration de la performance des installations" },
          ],
        },
        {
          kind: "methods",
          title: "Méthode d’intervention",
          items: [
            {
              title: "Maintenance préventive et curative",
              body: "Des interventions visant à préserver la sécurité, la disponibilité et la durabilité des équipements.",
            },
            {
              title: "Rénovation et modernisation",
              body: "Rénovation, modernisation et mise en conformité des installations.",
            },
            {
              title: "Performance des installations",
              body: "Amélioration de la performance des installations.",
            },
          ],
        },
        {
          kind: "contact-cta",
          title: "Un besoin de maintenance ou de rénovation ?",
          body: "Décrivez votre besoin ; nous vous répondrons par e-mail.",
          link: { label: "Nous contacter", href: "/contact" },
        },
      ],
    },
  ],
  actualites: [],
  jobs: [
    {
      slug: "electricien-hta-bt",
      title: "Électricien HTA-BT",
      contractType: "CDI",
      location: "Rabat",
      department: "Réseaux électriques",
      experience: "2 ans d’expérience",
      summary:
        "Raccordement, pose et mise en service de réseaux HTA-BT ; lecture de plans et respect des règles de sécurité sur chantier.",
      status: "open",
      featured: true,
      postedAt: "2026-11-02",
    },
    {
      slug: "chef-de-chantier-eclairage-public",
      title: "Chef de chantier éclairage public",
      contractType: "CDI",
      location: "Rabat",
      department: "Éclairage public",
      experience: "5 ans d’expérience",
      summary:
        "Encadrement des équipes de pose et suivi des chantiers d’éclairage public, de la préparation à la réception.",
      status: "open",
      featured: false,
      postedAt: "2026-11-10",
    },
    {
      slug: "technicien-cfo-cfa",
      title: "Technicien CFO/CFA",
      contractType: "CDD",
      location: "Rabat",
      summary:
        "Installation et mise en service de tableaux et de câblages CFO/CFA sur des chantiers de bâtiment.",
      status: "open",
      featured: false,
      postedAt: "2026-01-05",
      closingAt: "2026-02-28",
    },
  ],
  projects: [
    {
      slug: "eclairage-public-rabat-sale-2024",
      title: "Rénovation de l’éclairage public",
      service: "Éclairage public",
      domains: ["eclairage"],
      location: "Rabat-Salé-Kénitra",
      year: 2024,
      clientName: "Maître d’ouvrage public",
      scope:
        "Remplacement de 320 luminaires et mise en service de 12 armoires de commande.",
      body: {
        challenge:
          "Le réseau d’éclairage présentait des pannes récurrentes et une consommation élevée.",
        solution:
          "Étude photométrique, remplacement des luminaires par des LED et reprise des armoires de commande.",
        results:
          "Un éclairage homogène, une maintenance simplifiée et une consommation maîtrisée.",
      },
      featured: true,
      publishedAt: "2024-11-01",
    },
    {
      slug: "postes-transformation-kenitra-2023",
      title: "Deux postes de transformation à Kénitra",
      service: "Postes de transformation",
      domains: ["electricite-reseaux"],
      location: "Kénitra",
      year: 2023,
      clientName: "Collectivité locale",
      scope:
        "Fourniture, pose et raccordement de deux postes MT/BT pour un nouveau quartier.",
      body: {
        challenge:
          "Le quartier ne disposait pas du raccordement nécessaire à sa mise en service.",
        solution:
          "Génie civil, pose des postes, raccordement HTA et essais de mise en service.",
        results:
          "Deux postes livrés et raccordés, prêts pour le raccordement des abonnés.",
      },
      featured: true,
      publishedAt: "2023-06-01",
    },
    {
      slug: "cfo-cfa-casablanca-2024",
      title: "Distribution CFO/CFA d’un bâtiment tertiaire",
      service: "CFO/CFA",
      domains: ["electricite-reseaux"],
      location: "Casablanca",
      year: 2024,
      clientName: "Client privé",
      scope:
        "Tableaux, câblage et mise en service de la distribution électrique d’un immeuble de bureaux.",
      body: {
        challenge:
          "Une distribution à reprendre sans interrompre l’exploitation du bâtiment.",
        solution:
          "Phasage des coupures, pose des tableaux et reprise des câblages CFO/CFA.",
        results:
          "Une installation conforme, documentée et réceptionnée par le maître d’ouvrage.",
      },
      featured: false,
      publishedAt: "2024-03-01",
    },
    {
      slug: "eclairage-public-temara-2022",
      title: "Rénovation de l’éclairage public à Témara",
      service: "Éclairage public",
      domains: ["eclairage"],
      location: "Témara",
      year: 2022,
      clientName: "Collectivité locale",
      scope:
        "Remplacement de 180 luminaires et reprise des armoires de commande.",
      body: {
        challenge:
          "Le réseau d’éclairage de plusieurs quartiers présentait des pannes récurrentes.",
        solution:
          "Diagnostic du réseau, remplacement des luminaires et reprise des armoires de commande.",
        results:
          "Un réseau homogène et une maintenance simplifiée pour la collectivité.",
      },
      featured: false,
      publishedAt: "2022-09-01",
    },
    /*
     * Synthetic ongoing Chantiers en cours (#156/#162). Test-only records: no
     * real client name, no testimonial, no photograph, no result and no
     * completion claim. They stay unpublished in every pre-#162 scenario; the
     * `p1-chantiers-en-cours` and `p1-chantiers-mixte` scenarios publish them.
     * Distinct `publishedAt` dates drive the newest-first band order.
     */
    {
      slug: "renovation-eclairage-public-rabat-en-cours",
      title: "Rénovation de l’éclairage public — chantier en cours",
      status: "ongoing",
      service: "Éclairage public",
      domains: ["eclairage"],
      location: "Rabat-Salé-Kénitra",
      year: 2026,
      scope:
        "Remplacement de luminaires et reprise des armoires de commande, chantier en cours.",
      expectedCompletion: 2027,
      body: {
        challenge:
          "Le réseau d’éclairage présente des pannes récurrentes et une consommation élevée.",
        solution:
          "Étude photométrique, remplacement des luminaires par des LED et reprise des armoires de commande.",
      },
      featured: false,
      publishedAt: "2026-12-01",
    },
    {
      slug: "distribution-electrique-batiment-en-cours",
      title: "Distribution électrique d’un bâtiment tertiaire — chantier en cours",
      status: "ongoing",
      service: "CFO/CFA",
      domains: ["electricite-reseaux"],
      location: "Casablanca",
      year: 2026,
      scope:
        "Phasage des coupures, pose des tableaux et reprise des câblages CFO/CFA.",
      body: {
        challenge:
          "Une distribution à reprendre sans interrompre l’exploitation du bâtiment.",
        solution:
          "Phasage des coupures, pose des tableaux et reprise des câblages CFO/CFA.",
      },
      featured: false,
      publishedAt: "2026-11-15",
    },
    {
      slug: "renforcement-reseau-hta-kenitra-en-cours",
      title: "Renforcement d’un réseau HTA — chantier en cours",
      status: "ongoing",
      service: "Réseaux HTA/MT",
      domains: ["electricite-reseaux"],
      location: "Kénitra",
      year: 2025,
      scope:
        "Reprise des liaisons HTA et essais de mise en service, chantier en cours.",
      body: {
        challenge:
          "Le réseau existant ne couvre pas les besoins de raccordement du secteur.",
        solution:
          "Reprise des liaisons HTA, contrôle des protections et essais de mise en service.",
      },
      featured: false,
      publishedAt: "2026-10-01",
    },
  ],
  media: [],
} satisfies FixtureCorpus
