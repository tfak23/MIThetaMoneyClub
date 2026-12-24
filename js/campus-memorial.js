// ===========================
// Campus Memorial project: shown on the Money Club page and the Memorial page.
// This file is the only place its info lives. Change it here and both pages update.
// ===========================

const CAMPUS_MEMORIAL = {
    name: 'Campus Memorial',
    raised: 25000,
    goal: 50000,
    barLabel: 'On Hold',
    badge: 'Help Needed',
    status: 'Project On Hold — Volunteers Needed',
};

const campusMoney = amount => `$${amount.toLocaleString('en-US')}`;

function campusMemorialProgress() {
    const { raised, goal, barLabel } = CAMPUS_MEMORIAL;
    const pct = Math.round((raised / goal) * 100);
    return `
            <div class="progress-bar-track">
                <div class="progress-bar-fill-memorial" style="width: ${pct}%">
                    <span class="progress-bar-label">${pct}% &middot; ${barLabel}</span>
                </div>
            </div>
            <div class="fund-bar-amounts">
                <span>${campusMoney(raised)} raised</span>
                <span>Goal: ${campusMoney(goal)}</span>
            </div>`;
}

// Drawing, story and the volunteer button
function campusMemorialStory() {
    const { raised, goal, status } = CAMPUS_MEMORIAL;
    const emailTo = 'sigepsam@gmail.com,rrochon1901@gmail.com,sigep.mitheta.alumni@gmail.com';
    const emailSubject = encodeURIComponent('Campus Memorial - Volunteer Interest');
    const emailBody = encodeURIComponent('Hello,\n\nI am interested in volunteering to help support the MI Theta On Campus Memorial project at Lawrence Tech. Please let me know how I can get involved.\n\nThank you!');
    const mailtoLink = `mailto:${emailTo}?subject=${emailSubject}&body=${emailBody}`;

    return `
            <div class="memorial-image-container">
                <img src="assets/badges/memorial.jpg" alt="On Campus Memorial Design Concept" class="memorial-image" />
            </div>
            <div class="memorial-status-badge">${status}</div>
            <div class="memorial-context">
                <h3 class="memorial-section-heading">Background</h3>
                <p>In 2009, MI Theta brothers launched a combined campaign to establish the John Jurewicz II Burning Heart Scholarship and build an on-campus memorial honoring the fallen brothers of our chapter. The memorial effort ultimately raised ${campusMoney(raised)}, closing out its fundraising in 2017. We estimate it will take about another ${campusMoney(goal - raised)} to build it, for a total goal of ${campusMoney(goal)}.</p>
                <h3 class="memorial-section-heading">What Happened</h3>
                <p>In 2019, a design concept was developed and site approvals were secured from Lawrence Tech as we planned to have the site completed before our chapter's 50th anniversary celebration in 2021. Unfortunately, in 2020 construction costs increased significantly and much uncertainty for campus arose, and the project was put on hold.</p>
                <h3 class="memorial-section-heading">Where We Are Now</h3>
                <p>The funds are still earmarked and the vision remains intact, but we need help from brothers who can volunteer their time, expertise, or connections to work with Lawrence Tech and get this project back on track. Whether you have experience in construction, project management, university relations, or simply want to lend a hand — we want to hear from you.</p>
            </div>
            <div class="memorial-cta">
                <p class="memorial-cta-text">Interested in helping bring this memorial to life?</p>
                <a href="${mailtoLink}" class="memorial-volunteer-btn">I Am Interested</a>
            </div>`;
}

// Money Club page: opens when the Campus Memorial fund bar is clicked
function campusMemorialCard() {
    return `
        <div class="card memorial-card">
            <h2 class="memorial-title">${CAMPUS_MEMORIAL.name}</h2>
            <div class="accent-divider"></div>${campusMemorialStory()}
        </div>`;
}

// Memorial page: a section that starts closed, with the progress bar always showing
function campusMemorialSection() {
    return `
        <h2 class="section-title">${CAMPUS_MEMORIAL.name}</h2>
        <div class="accent-divider accent-divider-center"></div>
        <details class="card fold campus-fold">
            <summary>
                <div class="campus-summary">
                    <div class="fund-bar-header">
                        <span>About the project</span>
                        <span class="fund-onhold-badge">${CAMPUS_MEMORIAL.badge}</span>
                    </div>
                    ${campusMemorialProgress()}
                </div>
            </summary>
            <div class="campus-story">${campusMemorialStory()}
            </div>
        </details>`;
}
