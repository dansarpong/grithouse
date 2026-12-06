const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, bar, phone, topBar } = L;
const { HC } = require('./data.js');

const steps = (n, back) => `<div style="display: flex; flex-direction: column; gap: 10px;">
  <div style="display: flex; align-items: center; justify-content: space-between; min-height: 48px;">
    ${back ? `<a href="${back}" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; display: flex; align-items: center; justify-content: center; color: ${c('ink')};">${icon('chevL', 24, 2)}</a>` : '<span style="width: 44px;"></span>'}
    <span class="num" style="${LABEL}">Step ${n} of 4</span>${L.helpBtnSimple()}
  </div>
  <div aria-hidden="true" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px;">${[1, 2, 3, 4].map((i) => `<span style="height: 4px; background: ${i <= n ? c('ink') : c('track')};"></span>`).join('')}</div>
</div>`;

const signUp = {
  file: 'P3-SignUp.dc.html', title: 'Create account', w: 390, h: 844, row: 0,
  body: phone(`
    <div style="display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 17px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span>${L.helpBtnSimple()}</div>
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 32px;">${h1('Every habit, counted towards a goal.', 40)}${p('Free. No ads, no trackers. Miss a day and nothing resets.')}</div>
    <div style="display: flex; flex-direction: column; gap: 14px; padding-top: 8px;">
      ${L.field('Email', '', { id: 'su-email', type: 'email', placeholder: 'you@example.com', hint: 'The only thing we ask for. No name, no password.' })}
      <label style="display: flex; gap: 12px; align-items: center; min-height: 44px;"><input type="checkbox" style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 14px;">I’m 18 or older</span></label>
      ${L.btnPrimary('Email me a sign-in link', { href: 'P1-CheckEmail.dc.html' })}
      ${L.btnSecondary('Use a passkey', { ic: 'key' })}
    </div>
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 4px; align-items: center;">${small('Already have an account?')}${L.btnText('Sign in', { href: 'P1-SignIn.dc.html' })}${L.btnText('Privacy notice', { extra: `font-weight: 500; color: ${c('muted')};` })}</div>
  `, { pad: '0 20px 20px' }),
};

const ob1 = {
  file: 'P3-Onboard-Name.dc.html', title: 'Onboarding 1 · name', w: 390, h: 844, row: 0,
  body: phone(`
    ${steps(1, 'P3-SignUp.dc.html')}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 24px;">${h1('Name your hub.', 44)}${p('It’s the name at the top of Today. Change it any time.')}</div>
    ${L.field('Hub name', 'GritHouse', { id: 'ob-hub' })}
    <div style="display: flex; flex-wrap: wrap; gap: 8px;">${['GritHouse', 'Base', 'The Plan', 'HQ'].map((t, i) => `<button aria-pressed="${i === 0}" style="min-height: 40px; padding: 0 12px; border: 1px solid ${c('ink')}; background: ${i === 0 ? c('ink') : 'transparent'}; color: ${i === 0 ? c('inv') : c('ink')}; font-size: 13px; font-weight: 600;">${t}</button>`).join('')}</div>
    <div style="margin-top: auto;">${L.btnPrimary('Next', { href: 'P3-Onboard-Preset.dc.html' })}</div>
  `, { pad: '0 20px 28px' }),
};

const preset = (t, d, items, on) => `<label style="display: flex; gap: 14px; padding: 14px; margin-top: -2px; border: 2px solid ${c('ink')}; ${on ? `background: ${c('ink')}; color: ${c('inv')};` : ''}">
  <input type="radio" name="preset" ${on ? 'checked' : ''} style="width: 22px; height: 22px; margin: 2px 0 0; accent-color: ${on ? c('inv') : c('ink')};">
  <span style="display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 17px; font-weight: 700;">${t}</span><span style="font-size: 13px; line-height: 1.4;">${d}</span><span style="font-size: 12px; line-height: 1.4; ${on ? '' : `color: ${c('muted')};`}">${items}</span></span>
</label>`;
const ob2 = {
  file: 'P3-Onboard-Preset.dc.html', title: 'Onboarding 2 · starter', w: 390, h: 844, row: 0,
  body: phone(`
    ${steps(2, 'P3-Onboard-Name.dc.html')}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 24px;">${h1('Pick a starting point.', 40)}${p('It fills in a first goal and habits. You’ll edit them on the next step.')}</div>
    <div role="radiogroup" aria-label="Starter" style="display: flex; flex-direction: column;">
      ${preset('Minimal', 'Just Today and goals. Tasks, journal and lists stay off.', '1 goal · 2 habits', false)}
      ${preset('Builder', 'For a side project next to a full-time job.', 'Ship a side project · Code for an hour, Plan tomorrow, Workout', true)}
      ${preset('Student', 'For a term of study.', 'Pass my exams · Study 45 min, Sleep before 11', false)}
    </div>
    <div style="margin-top: auto;">${L.btnPrimary('Next', { href: 'P3-Onboard-Habits.dc.html' })}</div>
  `, { pad: '0 20px 28px' }),
};

const ob3 = {
  file: 'P3-Onboard-Habits.dc.html', title: 'Onboarding 3 · first goal', w: 390, h: 980, row: 0,
  body: phone(`
    ${steps(3, 'P3-Onboard-Preset.dc.html')}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 16px;">${h1('Your first goal and its habits.', 36)}${p('Edit anything. Two or three habits is plenty to start.', 'font-size: 14px;')}</div>
    ${L.field('Goal', 'Ship a side project by March', { id: 'ob-goal', hint: 'Consistency · each week the habits hit their target counts 1' })}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Habits that feed it', '3')}
      ${[['Code for an hour', '4 a week · after dinner', HC.indigo], ['Plan tomorrow', 'Daily · before I close the laptop', HC.slate], ['Workout', '3 a week · after work, 6 pm', HC.clay]].map(([n, s, col], i) => `<div style="display: flex; align-items: center; gap: 12px; min-height: 60px; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><span aria-hidden="true" style="width: 8px; height: 8px; background: ${col}; flex-shrink: 0;"></span><div style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; color: ${c('muted')};">${s}</span></div><button aria-label="Edit ${n}" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('pen', 18, 2)}</button><button aria-label="Remove ${n}" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 18, 2)}</button></div>`).join('')}
      <div style="padding-top: 6px;">${L.btnText('+ Add a habit')}</div>
    </div>
    <div style="margin-top: auto;">${L.btnPrimary('Next', { href: 'P3-Onboard-Theme.dc.html' })}</div>
  `, { pad: '0 20px 28px' }),
};

const ob4 = {
  file: 'P3-Onboard-Theme.dc.html', title: 'Onboarding 4 · look', w: 390, h: 844, row: 0,
  body: phone(`
    ${steps(4, 'P3-Onboard-Habits.dc.html')}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 24px;">${h1('Choose a look.', 44)}${p('You can change this later in Appearance.')}</div>
    <div role="radiogroup" aria-label="Theme" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">
      ${[['Light', '#F4F2EE', '#111111', false], ['Dark', '#141412', '#EDEBE6', false]].map(([n, bg, fg]) => `<label style="display: flex; flex-direction: column; gap: 8px; padding: 8px; border: 2px solid ${c('rule')};"><span aria-hidden="true" style="height: 96px; background: ${bg}; border: 1px solid ${c('rule')}; display: flex; flex-direction: column; gap: 6px; padding: 10px; box-sizing: border-box;"><span style="width: 60%; height: 10px; background: ${fg};"></span><span style="width: 100%; height: 2px; background: ${fg};"></span><span style="display: flex; gap: 6px; align-items: center;"><span style="width: 14px; height: 14px; background: ${fg};"></span><span style="width: 50%; height: 6px; background: ${fg}; opacity: 0.5;"></span></span><span style="width: 70%; height: 3px; background: #C8290F;"></span></span><span style="display: flex; gap: 8px; align-items: center; font-size: 14px; font-weight: 600;"><input type="radio" name="th" style="width: 20px; height: 20px; margin: 0; accent-color: ${c('ink')};">${n}</span></label>`).join('')}
    </div>
    <label style="display: flex; gap: 12px; align-items: center; min-height: 52px; padding: 0 12px; border: 2px solid ${c('ink')};"><input type="radio" name="th" checked style="width: 20px; height: 20px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 14px; font-weight: 600;">Match my phone</span></label>
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">${L.btnPrimary('Go to Today', { href: 'P1-Today.dc.html' })}</div>
  `, { pad: '0 20px 28px' }),
};

const consent = {
  file: 'P3-Consent.dc.html', title: 'Mood consent', w: 390, h: 844, row: 0,
  body: L.sheetScreen('Before you log mood', `
    ${p('Mood and journal entries are health information. We only keep them if you say yes, and you can change your mind any time in Privacy.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column;">
      ${[['lock', 'Stored in your account only, encrypted at rest'], ['eye', 'Never used for analytics, ads or anything else'], ['trash', 'Withdraw and we delete your mood history']].map(([ic, t], i) => `<div style="display: flex; gap: 12px; align-items: center; padding: 10px 0; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}">${icon(ic, 18, 2)}<span style="font-size: 14px;">${t}</span></div>`).join('')}
    </div>
    ${L.btnPrimary('Yes, keep my mood', { ic: null })}
    ${L.btnSecondary('Not now')}
    ${small('Shown the first time you tap a mood. Journal asks separately the first time you open it.')}
  `, { behind: `${topBar('GritHouse')}<div style="padding-top: 16px;">${h1('Today', 48)}</div><div style="padding-top: 16px;">${L.moodRow(-1)}</div>` }),
};

const privacy = {
  file: 'P3-Privacy.dc.html', title: 'Privacy', w: 390, h: 1000, row: 1,
  body: phone(`
    ${topBar('Settings', { back: 'P1-Settings.dc.html', sync: 'synced' })}
    ${h1('Privacy', 44)}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Consent')}
      ${L.toggle('Keep my mood', true, { desc: 'Given 7 Jan 2027. Turning this off deletes your mood history.' })}
      ${L.toggle('Keep my journal', false, { desc: 'Not given. Journal stays off until you open it and agree.' })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Your data')}
      ${L.listRow('Export everything', { sub: 'JSON and CSV', ic: 'download', href: 'P1-Settings.dc.html' })}
      ${L.listRow('Privacy notice', { sub: 'What we store and why', ic: 'shield' })}
      ${L.listRow('Delete account', { sub: 'Removes everything', ic: 'trash', href: 'P3-DeleteAccount.dc.html', last: true })}
    </div>
    ${small('Accounts unused for 24 months are deleted, after a warning email 30 days before.')}
  `, { nav: 'More', navItems: L.NAV_P2 }),
};

const deleteAcc = {
  file: 'P3-DeleteAccount.dc.html', title: 'Delete account', w: 390, h: 900, row: 1,
  body: phone(`
    ${topBar('Privacy', { back: 'P3-Privacy.dc.html', sync: null })}
    ${h1('Delete your account', 40)}
    <div style="display: flex; flex-direction: column;">
      ${[['Right away', 'Habits, goals, check-ins, mood, journal, tasks and lists are removed from every device and our database.'], ['Within 35 days', 'Copies in encrypted backups are gone too.'], ['Not affected', 'Nothing. There is no one else’s data in your account.']].map(([a, b], i) => `<div style="display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 12px; padding: 12px 0; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><b style="font-size: 14px;">${a}</b><span style="font-size: 14px; line-height: 1.45; color: ${c('ink2')};">${b}</span></div>`).join('')}
    </div>
    ${L.btnSecondary('Export my data first', { ic: 'download', href: 'P1-Settings.dc.html' })}
    ${L.field('Type DELETE to confirm', '', { id: 'da-confirm', placeholder: 'DELETE' })}
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">${L.btnPrimary('Delete my account', { ic: 'trash' })}${L.btnText('Keep my account', { href: 'P3-Privacy.dc.html' })}</div>
  `, { pad: '0 20px 28px' }),
};

const feedback = {
  file: 'P3-Feedback.dc.html', title: 'Feedback', w: 390, h: 844, row: 1,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    ${h1('Send feedback', 40)}
    ${p('An idea, a bug, something that annoyed you. It goes straight to the person who builds GritHouse.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column; gap: 6px;"><label for="fb-msg" style="font-size: 13px; font-weight: 600;">Message</label><textarea id="fb-msg" rows="6" style="border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 12px; font-size: 16px; line-height: 1.5; resize: vertical; border-radius: 0;"></textarea></div>
    ${L.field('Reply email (optional)', '', { id: 'fb-mail', type: 'email', placeholder: 'you@example.com', hint: 'Leave empty to send anonymously.' })}
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 10px;">${L.btnPrimary('Send', { ic: 'message' })}${small('Stored: your message, app version 1.0.0 and the reply email if you add one. Nothing else.')}</div>
  `, { pad: '0 20px 28px' }),
};

const support = {
  file: 'P3-Support.dc.html', title: 'About and support', w: 390, h: 844, row: 1,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 12px;">${label('About', `color: ${c('muted')};`)}${h1('GritHouse is free for everyone.', 40)}${p('No ads, no trackers, no paid tier. It’s built by one person, after work.')}</div>
    <div style="border: 2px solid ${c('ink')}; padding: 16px; display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; gap: 12px; align-items: center;">${icon('coffee', 28, 2)}<span style="font-size: 17px; font-weight: 700;">If it helps you</span></div>
      ${p('You can buy the builder a coffee. It changes nothing in the app.', 'font-size: 14px;')}
      ${L.btnPrimary('Buy me a coffee', { ic: 'arrowR', href: '#' })}
      ${small('Opens Buy Me a Coffee in your browser.')}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${L.listRow('Send feedback', { ic: 'message', href: 'P3-Feedback.dc.html' })}
      ${L.listRow('Privacy', { ic: 'shield', href: 'P3-Privacy.dc.html', last: true })}
    </div>
    <div style="margin-top: auto;">${small('Version 1.0.0')}</div>
  `, { pad: '0 20px 28px' }),
};

module.exports = [signUp, ob1, ob2, ob3, ob4, consent, privacy, deleteAcc, feedback, support];
