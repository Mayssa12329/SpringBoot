import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdoptAnimalService } from '../adoptanimal/core/adopt-animal.service';
import { ApiError, StatutCandidature, StatutRencontre, SuiviCandidature } from '../adoptanimal/core/models';
import { AuthService } from '../../services/auth.service';

/** Scénario 3 : le propriétaire suit l'état de ses candidatures d'adoption. */
@Component({
  selector: 'app-mes-candidatures',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="mc-page">
      <section class="mc-hero">
        <div class="mc-hero-copy">
          <h1>Mes candidatures</h1>
          <p>Retrouvez vos demandes, les prochaines rencontres et chaque étape vers une belle histoire.</p>
          <div class="mc-hero-actions">
            <button type="button" class="mc-primary" (click)="goAdoption()">
              Découvrir les animaux
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6"/>
              </svg>
            </button>
            <button type="button" class="mc-refresh" (click)="load()" [disabled]="loading()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                <path d="M20 7v5h-5M4 17v-5h5"/>
                <path d="M5.6 9A7 7 0 0 1 17 6l3 6M4 12l3 6a7 7 0 0 0 11.4-3"/>
              </svg>
              Actualiser
            </button>
          </div>
        </div>
        <div class="mc-hero-art">
          <div class="mc-art-orbit orbit-one"></div>
          <div class="mc-art-orbit orbit-two"></div>
          <img src="/assets/images/chat.png" alt="Chat prêt à rencontrer sa future famille" />
        </div>
        <span class="mc-hero-paw paw-one" aria-hidden="true">✳</span>
        <span class="mc-hero-paw paw-two" aria-hidden="true">✳</span>
      </section>

      @if (!loading() && !error()) {
        <section class="mc-stats" aria-label="Résumé de mes candidatures">
          <article class="mc-stat-card">
            <span class="mc-stat-icon icon-total" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>
              </svg>
            </span>
            <span class="mc-stat-value">{{ candidatures().length }}</span>
            <span class="mc-stat-label">Candidature(s)</span>
          </article>
          <article class="mc-stat-card">
            <span class="mc-stat-icon icon-progress" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
              </svg>
            </span>
            <span class="mc-stat-value">{{ inProgressCount() }}</span>
            <span class="mc-stat-label">En cours d'étude</span>
          </article>
          <article class="mc-stat-card">
            <span class="mc-stat-icon icon-meeting" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 15l2.5 2.5L16 12"/>
              </svg>
            </span>
            <span class="mc-stat-value">{{ meetingsCount() }}</span>
            <span class="mc-stat-label">Rencontre(s) planifiée(s)</span>
          </article>
          <article class="mc-stat-card">
            <span class="mc-stat-icon icon-approved" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M20 7 10 17l-5-5"/><path d="M21 12a9 9 0 1 1-5.3-8.2"/>
              </svg>
            </span>
            <span class="mc-stat-value">{{ acceptedCount() }}</span>
            <span class="mc-stat-label">Acceptée(s)</span>
          </article>
        </section>
      }

      <section class="mc-content">
        <header class="mc-section-head">
          <div>
            <span class="mc-section-kicker">MON ESPACE ADOPTION</span>
            <h2>Le suivi de mes demandes</h2>
          </div>
          @if (!loading() && !error() && candidatures().length > 0) {
            <span class="mc-results">{{ candidatures().length }} résultat(s)</span>
          }
        </header>

        @if (loading()) {
          <div class="mc-list">
            @for (i of [1, 2, 3]; track i) {
              <div class="mc-skeleton">
                <span class="skeleton-image"></span>
                <span class="skeleton-lines"><i></i><i></i><i></i></span>
              </div>
            }
          </div>
        } @else if (error(); as msg) {
          <div class="mc-state-card mc-error" role="alert">
            <div class="mc-state-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                <path d="M12 9v4m0 4h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3l-7.5-13.1a2 2 0 0 0-3.4 0Z"/>
              </svg>
            </div>
            <div class="mc-state-copy">
              <h3>Le suivi est momentanément indisponible</h3>
              <p>{{ msg }}</p>
              <span>Vos candidatures restent enregistrées. Vous pouvez réessayer dans un instant.</span>
            </div>
            <button type="button" class="mc-primary" (click)="load()">Réessayer</button>
          </div>
        } @else if (candidatures().length === 0) {
          <div class="mc-state-card mc-empty">
            <div class="mc-empty-art">
              <img src="/assets/images/hero-pets.webp" alt="" aria-hidden="true" />
            </div>
            <div class="mc-state-copy">
              <span class="mc-section-kicker">UNE BELLE RENCONTRE VOUS ATTEND</span>
              <h3>Pas encore de candidature</h3>
              <p>Parcourez les animaux à adopter et envoyez une demande. Vous pourrez suivre ici chaque étape.</p>
              <button type="button" class="mc-primary" (click)="goAdoption()">
                Parcourir les annonces
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6"/>
                </svg>
              </button>
            </div>
          </div>
        } @else {
          <div class="mc-list">
            @for (c of candidatures(); track c.id) {
              <article class="mc-card">
                <div class="mc-photo">
                  <img [src]="c.annoncePhotoUrl || '/assets/images/hero-pets.webp'"
                       [alt]="c.annonceNom ?? 'Animal proposé à l’adoption'" loading="lazy">
                  <span class="mc-photo-ref">Réf. {{ c.annonceId }}</span>
                </div>

                <div class="mc-body">
                  <div class="mc-card-top">
                    <div>
                      <span class="mc-card-kicker">CANDIDATURE N° {{ c.id }}</span>
                      <h3>{{ c.annonceNom ?? ('Annonce n° ' + c.annonceId) }}</h3>
                    </div>
                    <span class="mc-badge" [class]="'mc-badge st-' + c.statut.toLowerCase()">{{ label(c.statut) }}</span>
                  </div>
                  <div class="mc-meta">
                    @if (c.annonceEspece) {
                      <span class="mc-meta-item">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                          <path d="M12 11c-1.8 0-3.3 1.5-3.3 3.8 0 2.3 1.5 4.2 3.3 4.2s3.3-1.9 3.3-4.2c0-2.3-1.5-3.8-3.3-3.8ZM7 9.5C5.9 9.5 5 10.4 5 11.5S5.9 13.5 7 13.5s2-.9 2-2S8.1 9.5 7 9.5Zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Z"/>
                        </svg>
                        {{ c.annonceEspece }}
                      </span>
                    }
                    <span class="mc-meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                        <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
                      </svg>
                      Envoyée le {{ c.createdAt | date: 'dd/MM/yyyy à HH:mm' }}
                    </span>
                  </div>
                  @if (c.commentaire) {
                    <p class="mc-comment">« {{ c.commentaire }} »</p>
                  }

                  @if (c.rencontre; as r) {
                    <div class="mc-rencontre">
                      <span class="mc-rencontre-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                          <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/>
                        </svg>
                      </span>
                      <span class="mc-rencontre-label">Rencontre</span>
                      <span class="mc-rencontre-date">{{ r.dateRencontre | date: 'EEEE d MMMM à HH:mm' }}</span>
                      <span class="mc-badge" [class]="'mc-badge st-' + r.statut.toLowerCase()">{{ rencontreLabel(r.statut) }}</span>
                    </div>
                  }

                  @if (c.historique.length) {
                    <details class="mc-history">
                      <summary>Historique des décisions <span>{{ c.historique.length }}</span></summary>
                      <ol>
                        @for (h of c.historique; track h.id) {
                          <li>
                            <span class="mc-history-dot"></span>
                            <span class="mc-history-decision">{{ h.decision }}</span>
                            <time>{{ h.createdAt | date: 'dd/MM/yyyy à HH:mm' }}</time>
                            @if (h.motif) { <p>{{ h.motif }}</p> }
                          </li>
                        }
                      </ol>
                    </details>
                  }
                </div>
              </article>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .mc-page {
      --green: #078c68;
      --green-dark: #06634f;
      --ink: #122b3a;
      --muted: #647887;
      max-width: 1220px;
      margin: 0 auto;
      padding: 28px 28px 64px;
      color: var(--ink);
    }
    .mc-hero {
      min-height: 270px;
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 38px 48px;
      border: 1px solid #d7eee4;
      border-radius: 28px;
      background: url('/arr.webp') center / cover no-repeat;
      box-shadow: 0 14px 35px rgba(23, 96, 69, .08);
    }
    .mc-hero-copy { position: relative; z-index: 2; max-width: 610px; }
    .mc-section-kicker {
      display: inline-flex; align-items: center; gap: 8px;
      color: #07805e; font-size: .72rem; font-weight: 800; letter-spacing: .12em;
      text-transform: uppercase;
    }
    .mc-hero h1 { margin: 17px 0 10px; color: #102b3d; font-size: clamp(2rem, 3.2vw, 2.75rem);
      line-height: 1.08; letter-spacing: -.045em; font-weight: 850; }
    .mc-hero-copy > p { max-width: 550px; margin: 0; color: #56717a; font-size: 1rem; line-height: 1.65; }
    .mc-hero-actions { display: flex; flex-wrap: wrap; gap: 11px; margin-top: 23px; }
    .mc-primary, .mc-refresh {
      min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 9px;
      border-radius: 12px; padding: 0 17px; cursor: pointer; font: inherit; font-size: .88rem; font-weight: 750;
      transition: transform .18s ease, box-shadow .18s ease, background .18s ease;
    }
    .mc-primary { border: 1px solid #078c68; background: #078c68; color: #fff;
      box-shadow: 0 7px 16px rgba(7, 140, 104, .2); }
    .mc-primary:hover { background: #067457; transform: translateY(-1px); box-shadow: 0 10px 20px rgba(7, 140, 104, .24); }
    .mc-primary svg, .mc-refresh svg { width: 17px; height: 17px; }
    .mc-refresh { border: 1px solid #c7e1d4; background: rgba(255, 255, 255, .74); color: #214657; }
    .mc-refresh:hover:not(:disabled) { background: #fff; transform: translateY(-1px); }
    .mc-refresh:disabled { opacity: .55; cursor: default; }
    .mc-hero-art { position: absolute; right: 30px; bottom: 0; width: min(43%, 475px); height: 100%;
      display: flex; align-items: flex-end; justify-content: center; }
    .mc-hero-art > img { position: relative; z-index: 1; width: 100%; max-height: 248px; object-fit: contain;
      object-position: center bottom; filter: drop-shadow(0 12px 14px rgba(42, 93, 71, .12)); }
    .mc-art-orbit { position: absolute; border: 1px solid rgba(8, 140, 104, .12); border-radius: 50%; }
    .orbit-one { width: 340px; height: 340px; right: 42px; bottom: -175px; }
    .orbit-two { width: 260px; height: 260px; right: 82px; bottom: -132px; background: rgba(255, 255, 255, .18); }
    .mc-hero-paw { position: absolute; color: rgba(7, 140, 104, .16); }
    .paw-one { right: 40%; top: 28px; font-size: 26px; }
    .paw-two { right: 8%; bottom: 27px; font-size: 20px; }
    .mc-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin: 20px 0 35px; }
    .mc-stat-card { min-height: 104px; position: relative; display: grid; grid-template-columns: 46px 1fr;
      grid-template-rows: 1fr 1fr; align-items: center; column-gap: 13px; padding: 17px 18px;
      border: 1px solid #e6efed; border-radius: 18px; background: #fff;
      box-shadow: 0 6px 18px rgba(21, 60, 67, .045); }
    .mc-stat-icon { grid-row: 1 / 3; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 14px; }
    .mc-stat-icon svg { width: 22px; height: 22px; }
    .icon-total { background: #e6f7ef; color: #078c68; }
    .icon-progress { background: #fff4dc; color: #c47b10; }
    .icon-meeting { background: #e9f1ff; color: #497bd0; }
    .icon-approved { background: #e5f7ed; color: #319666; }
    .mc-stat-value { align-self: end; color: #142e40; font-size: 1.5rem; line-height: 1; font-weight: 850; }
    .mc-stat-label { align-self: start; margin-top: 5px; color: #70838c; font-size: .76rem; font-weight: 600; }
    .mc-content { margin-top: 29px; }
    .mc-section-head { display: flex; align-items: end; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
    .mc-section-head h2 { margin: 6px 0 0; color: #163345; font-size: 1.45rem; letter-spacing: -.025em; }
    .mc-section-kicker { font-size: .65rem; }
    .mc-results { padding: 7px 11px; border: 1px solid #e1eee8; border-radius: 999px; background: #fff;
      color: #658078; font-size: .75rem; font-weight: 700; }
    .mc-list { display: grid; gap: 14px; }
    .mc-card { display: flex; gap: 19px; padding: 17px; border: 1px solid #e5eeeb; border-radius: 20px;
      background: #fff; box-shadow: 0 7px 22px rgba(22, 65, 68, .045); transition: transform .18s ease, box-shadow .18s ease; }
    .mc-card:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(22, 65, 68, .08); }
    .mc-photo { position: relative; width: 148px; min-height: 148px; flex: 0 0 148px; overflow: hidden;
      border-radius: 16px; background: #e9f7ef; }
    .mc-photo img { width: 100%; height: 100%; min-height: 148px; display: block; object-fit: cover; }
    .mc-photo-ref { position: absolute; left: 9px; bottom: 9px; padding: 5px 8px; border: 1px solid rgba(255,255,255,.7);
      border-radius: 8px; background: rgba(255,255,255,.9); color: #47636b; font-size: .68rem; font-weight: 800; }
    .mc-body { flex: 1; min-width: 0; padding: 2px 2px 0 0; }
    .mc-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .mc-card-kicker { color: #87999d; font-size: .63rem; font-weight: 800; letter-spacing: .1em; }
    .mc-card-top h3 { margin: 5px 0 0; color: #183546; font-size: 1.15rem; font-weight: 800; }
    .mc-badge { flex: 0 0 auto; display: inline-flex; align-items: center; padding: 6px 11px; border-radius: 999px;
      background: #eef2f3; color: #52656b; font-size: .72rem; font-weight: 800; }
    .st-soumise, .st-planifiee { background: #e7f2ff; color: #3168a7; }
    .st-en_examen { background: #fff2d8; color: #a16612; }
    .st-acceptee, .st-effectuee { background: #e2f6e9; color: #27794e; }
    .st-refusee, .st-annulee { background: #ffebea; color: #b34f4e; }
    .mc-meta { display: flex; flex-wrap: wrap; gap: 9px 18px; margin: 12px 0 0; }
    .mc-meta-item { display: inline-flex; align-items: center; gap: 7px; color: #71838a; font-size: .78rem; font-weight: 600; }
    .mc-meta-item svg { width: 16px; height: 16px; color: #078c68; }
    .mc-comment { margin: 13px 0 0; padding: 10px 12px; border-left: 3px solid #90d6b4; border-radius: 0 9px 9px 0;
      background: #f3fbf6; color: #58716c; font-size: .82rem; line-height: 1.55; }
    .mc-rencontre { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 13px; padding: 10px 12px;
      border: 1px solid #e4eee9; border-radius: 12px; background: #f8fcf9; color: #4d6768; font-size: .78rem; }
    .mc-rencontre-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 9px;
      background: #e4f5eb; color: #078c68; }
    .mc-rencontre-icon svg { width: 16px; height: 16px; }
    .mc-rencontre-label { font-weight: 800; color: #286953; }
    .mc-rencontre-date { flex: 1; font-weight: 650; }
    .mc-history { margin-top: 13px; }
    .mc-history summary { width: fit-content; cursor: pointer; color: #688078; font-size: .75rem; font-weight: 700; }
    .mc-history summary span { margin-left: 5px; padding: 2px 7px; border-radius: 999px; background: #eaf5ee; color: #367a59; }
    .mc-history ol { list-style: none; margin: 11px 0 0 4px; padding: 0 0 0 16px; border-left: 2px solid #dceee3; }
    .mc-history li { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 3px 0 8px;
      color: #687c7c; font-size: .74rem; }
    .mc-history-dot { position: absolute; left: -21px; top: 6px; width: 8px; height: 8px; border-radius: 50%; background: #36a979; }
    .mc-history-decision { color: #294a45; font-weight: 750; }
    .mc-history time { color: #94a4a4; }
    .mc-history li p { width: 100%; margin: 0; color: #70817f; }
    .mc-state-card { display: flex; align-items: center; gap: 18px; padding: 24px; border: 1px solid #e5eeeb;
      border-radius: 20px; background: #fff; box-shadow: 0 8px 25px rgba(22, 65, 68, .04); }
    .mc-error { border-color: #f3d6ce; background: linear-gradient(110deg, #fff 0%, #fff9f6 100%); }
    .mc-state-icon { flex: 0 0 48px; width: 48px; height: 48px; display: grid; place-items: center; border-radius: 15px;
      background: #fff0e9; color: #cd7556; }
    .mc-state-icon svg { width: 25px; height: 25px; }
    .mc-state-copy { flex: 1; }
    .mc-state-copy h3 { margin: 0 0 6px; color: #183546; font-size: 1.08rem; }
    .mc-state-copy p { margin: 0; color: #687e83; font-size: .86rem; line-height: 1.55; }
    .mc-state-copy > span { display: block; margin-top: 5px; color: #98a5a6; font-size: .74rem; }
    .mc-empty { min-height: 240px; overflow: hidden; background: linear-gradient(100deg, #fff 0%, #f3fbf6 100%); }
    .mc-empty-art { width: 280px; height: 180px; flex: 0 0 280px; display: grid; place-items: center; overflow: hidden;
      border-radius: 16px; background: #e4f6eb; }
    .mc-empty-art img { width: 115%; height: 100%; object-fit: cover; }
    .mc-empty .mc-state-copy h3 { margin: 8px 0; font-size: 1.35rem; }
    .mc-empty .mc-state-copy p { max-width: 490px; margin-bottom: 16px; }
    .mc-skeleton { min-height: 148px; display: flex; gap: 18px; padding: 16px; border: 1px solid #e9efed;
      border-radius: 20px; background: #fff; }
    .skeleton-image, .skeleton-lines i { display: block; border-radius: 12px; background: linear-gradient(90deg, #f0f4f2 25%, #e5ece8 37%, #f0f4f2 63%);
      background-size: 400% 100%; animation: mc-shimmer 1.4s ease infinite; }
    .skeleton-image { width: 148px; flex: 0 0 148px; }
    .skeleton-lines { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 12px; }
    .skeleton-lines i { height: 13px; width: 60%; }
    .skeleton-lines i:first-child { width: 38%; height: 19px; }
    .skeleton-lines i:last-child { width: 78%; }
    @keyframes mc-shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
    @media (max-width: 850px) {
      .mc-page { padding: 20px 18px 48px; }
      .mc-hero { min-height: 250px; padding: 30px; }
      .mc-hero-copy { max-width: 58%; }
      .mc-hero-art { right: 10px; width: 43%; }
      .mc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 600px) {
      .mc-page { padding: 14px 12px 36px; }
      .mc-hero { min-height: 0; padding: 24px 20px 180px; border-radius: 22px; }
      .mc-hero-copy { max-width: 100%; }
      .mc-hero h1 { font-size: 2rem; }
      .mc-hero-copy > p { font-size: .9rem; }
      .mc-hero-art { right: 12px; width: 82%; height: 175px; }
      .mc-hero-art > img { max-height: 165px; }
      .mc-hero-paw { display: none; }
      .mc-stats { gap: 9px; margin: 14px 0 27px; }
      .mc-stat-card { min-height: 91px; grid-template-columns: 36px 1fr; column-gap: 9px; padding: 12px 10px; border-radius: 14px; }
      .mc-stat-icon { width: 35px; height: 35px; border-radius: 11px; }
      .mc-stat-icon svg { width: 18px; height: 18px; }
      .mc-stat-value { font-size: 1.25rem; }
      .mc-stat-label { font-size: .66rem; }
      .mc-section-head { align-items: flex-start; flex-direction: column; }
      .mc-section-head h2 { font-size: 1.25rem; }
      .mc-card { flex-direction: column; padding: 12px; gap: 13px; border-radius: 17px; }
      .mc-photo { width: 100%; height: 180px; min-height: 180px; flex-basis: 180px; }
      .mc-photo img { min-height: 180px; }
      .mc-card-top h3 { font-size: 1rem; }
      .mc-card-top { gap: 7px; }
      .mc-badge { font-size: .64rem; padding: 5px 8px; }
      .mc-meta { gap: 7px 12px; }
      .mc-meta-item { font-size: .71rem; }
      .mc-rencontre { gap: 7px; }
      .mc-rencontre-date { flex-basis: calc(100% - 44px); }
      .mc-state-card { align-items: flex-start; flex-wrap: wrap; padding: 17px; }
      .mc-state-copy { flex-basis: calc(100% - 68px); }
      .mc-error .mc-primary { margin-left: 66px; }
      .mc-empty-art { width: 100%; height: 140px; flex-basis: 100%; }
      .mc-skeleton { min-height: 125px; gap: 12px; padding: 12px; }
      .skeleton-image { width: 92px; flex-basis: 92px; }
    }
  `]
})
export class MesCandidaturesComponent implements OnInit {
  private readonly api = inject(AdoptAnimalService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly candidatures = signal<SuiviCandidature[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly inProgressCount = computed(() =>
    this.candidatures().filter(c => c.statut === 'SOUMISE' || c.statut === 'EN_EXAMEN').length);
  protected readonly meetingsCount = computed(() =>
    this.candidatures().filter(c => c.rencontre?.statut === 'PLANIFIEE').length);
  protected readonly acceptedCount = computed(() =>
    this.candidatures().filter(c => c.statut === 'ACCEPTEE').length);

  private static readonly STATUT_LABELS: Record<StatutCandidature, string> = {
    SOUMISE: 'Soumise', EN_EXAMEN: 'En examen', ACCEPTEE: 'Acceptée', REFUSEE: 'Refusée'
  };
  private static readonly RENCONTRE_LABELS: Record<StatutRencontre, string> = {
    PLANIFIEE: 'Planifiée', EFFECTUEE: 'Effectuée', ANNULEE: 'Annulée'
  };

  ngOnInit(): void {
    this.load();
  }

  protected label(statut: StatutCandidature): string {
    return MesCandidaturesComponent.STATUT_LABELS[statut];
  }

  protected rencontreLabel(statut: StatutRencontre): string {
    return MesCandidaturesComponent.RENCONTRE_LABELS[statut];
  }

  protected goAdoption(): void {
    void this.router.navigateByUrl('/adoptanimal');
  }

  protected load(): void {
    const candidatId = this.auth.currentUser()?.id;
    if (!candidatId) {
      this.error.set('Utilisateur non identifié.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.suivreCandidatures(candidatId).subscribe({
      next: list => {
        this.candidatures.set(list);
        this.loading.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.candidatures.set([]);
        const apiMessage = (e.error as Partial<ApiError> | null)?.message;
        this.error.set(e.status === 404
          ? 'Impossible d’afficher vos demandes pour le moment. Réessayez dans quelques instants.'
          : apiMessage ?? (e.status === 0
            ? 'Le service adoption est injoignable.'
            : 'Impossible de charger vos candidatures.'));
        this.loading.set(false);
      }
    });
  }
}
