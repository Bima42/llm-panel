# LLM Panel - Product Requirements Document

## Vue d'ensemble

LLM Panel est une application desktop qui reproduit la fonctionnalité de "text thread" de Zed Editor, avec une extensibilité améliorée. L'application offre un contrôle total sur les interactions avec les LLM via une interface markdown éditable.

## Motivation

- **Contrôle total** : Pas de system prompts cachés, tout est visible et modifiable
- **Édition complète** : Toutes les réponses (user et agent) sont éditables à tout moment
- **Extensibilité** : Zed est limité par son architecture Rust, nous voulons une base facilement extensible
- **Simplicité** : Une interface minimaliste focalisée sur l'essentiel

## Stack technique

- **Frontend** : React + TypeScript
- **Desktop** : Electron
- **Commandes custom** : Python
- **LLM Provider** : OpenRouter uniquement

## Architecture

### Stockage local

Tous les fichiers sont stockés localement dans un dossier dédié :
- Chats sauvegardés
- Prompts
- Commandes custom
- Configuration (settings.json)

### Worktree

Un worktree est défini à l'ouverture d'un chat, servant de contexte pour les commandes comme `/file`.

## Fonctionnalités principales

### Éditeur

- Éditeur full page en markdown sans rendering (sauf coloration syntaxique)
- Tout le contenu reste éditable (messages user et agent)

### Commandes

#### `/file`
- Sélection de fichiers depuis le worktree
- Conversion en markdown et insertion dans le chat
- Le contenu reste statique après insertion

#### `/prompt`
- Liste de prompts prédéfinis
- Insertion directe dans l'éditeur

#### Commandes custom
- Stockées dans un dossier dédié
- Structure standardisée obligatoire
- Écrites en Python
- Chargement automatique dans l'application

### Gestion des modèles

- Sélection du modèle via la navbar
- Compteur de tokens en temps réel : `tokens utilisés / limite du modèle` (ex: `20k/1M`)
- Configuration via OpenRouter

### Navigation et UI

#### Navbar (en haut)
- Historique des chats
- Bouton nouveau chat
- Sélecteur de modèle
- Compteur de tokens
- Accès à :
  - Page des prompts
  - Page des settings

#### Zone principale
- Éditeur full page

#### Controls
- Bouton envoyer (bottom-right)
- Shortcut clavier pour envoyer

### Pages additionnelles

#### Page Prompts
- Visualisation de tous les prompts
- Édition des prompts

#### Page Settings
- Format : JSON éditable
- Configuration des shortcuts
- API key OpenRouter
- Autres paramètres configurables

## Contraintes et simplicité

- **Pas d'authentification** : Aucun login, account ou user
- **Application locale** : Tout fonctionne en local
- **Configuration minimale** : Juste l'API key dans les settings
- **Pas de complexité inutile** : Focus sur les fonctionnalités essentielles

## Accès système

L'application doit pouvoir accéder à :
- File tree locale
- Worktree du projet
- Système de fichiers pour les commandes custom
- Exécution de scripts Python