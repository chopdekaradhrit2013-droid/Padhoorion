const http = require('http');

const BASE_URL = 'http://localhost:3000';

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        ...headers,
      },
    };

    let payload = null;
    if (body) {
      if (typeof body === 'object' && !(body instanceof Buffer)) {
        payload = JSON.stringify(body);
        options.headers['Content-Type'] = 'application/json';
      } else {
        payload = body;
      }
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: json,
        });
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function parseCookies(res) {
  const setCookie = res.headers['set-cookie'];
  if (!setCookie) return '';
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

async function runTests() {
  console.log('--- STARTING PADHOORION END-TO-END VALIDATION (MODERATION & VERIFICATION) ---');
  let failures = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
    } else {
      console.error(`[FAIL] ${testName}`);
      failures++;
    }
  }

  let createdUserIds = [];
  let createdResourceIds = [];
  let createdAnnId = null;
  let adminCookie = '';
  let savedEmailSnapshot = null;

  try {
    // Snapshot production AppSetting email keys so running tests preserves saved keys
    const { PrismaClient: InitPrisma } = require('@prisma/client');
    const epInit = new InitPrisma();
    const eKeys = ['email_gmail_user', 'email_gmail_app_password', 'email_verification_enabled'];
    savedEmailSnapshot = await epInit.appSetting.findMany({ where: { key: { in: eKeys } } });
    // Temporarily pause live email verification during synthetic E2E signups
    await epInit.appSetting.upsert({
      where: { key: 'email_verification_enabled' },
      update: { value: 'false' },
      create: { key: 'email_verification_enabled', value: 'false' },
    });
    await epInit.$disconnect();
    // 1. Landing Page & Public Active Announcements
    console.log('\n1. Testing Landing Page & Public Announcements...');
    const homeRes = await request('GET', '/');
    assert(homeRes.status === 200, 'Homepage renders with status 200');

    const annRes = await request('GET', '/api/announcements/active');
    assert(annRes.status === 200 && Array.isArray(annRes.data.announcements), 'Active announcements endpoint returns valid list');

    // 2. Admin Authentication
    console.log('\n2. Testing Admin Login (Adhrit)...');
    const adminLogin = await request('POST', '/api/auth/login', {
      identifier: 'chopdekaradhrit2013@gmail.com',
      password: 'HALAMADRID123',
    });
    assert(adminLogin.status === 200 && adminLogin.data.user.role === 'ADMIN', 'Admin login succeeds with credentials (role=ADMIN, grade=8th Grade)');
    adminCookie = parseCookies(adminLogin);

    // 3. Fast 1-Step Student Registration (mixed case username)
    console.log('\n3. Testing 1-Step Student Registration...');
    const testStudentName = `Student_${Date.now().toString().slice(-4)}`;
    const studentEmail = `${testStudentName.toLowerCase()}@gmail.com`;

    const regRes = await request('POST', '/api/auth/register', {
      username: testStudentName,
      email: studentEmail,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '7th Grade',
    });
    assert(regRes.status === 201 && regRes.data.user.isVerified === true, 'Registration succeeds immediately without verification');
    assert(regRes.headers['set-cookie'] && regRes.headers['set-cookie'][0].includes('Max-Age=2592000'), 'Registration issues 30-day persistent session cookie');
    createdUserIds.push(regRes.data.user.id);
    let studentCookie = parseCookies(regRes);

    // 4. Student Login (Email + Case-Insensitive Username + Admin Directory Visibility)
    console.log('\n4. Testing Student Login & Admin Visibility...');
    const loginRes = await request('POST', '/api/auth/login', {
      identifier: studentEmail,
      password: 'StudentPass@123',
    });
    assert(loginRes.status === 200 && loginRes.data.user.isVerified === true, 'Student successfully logs in with email');

    const lowerLoginRes = await request('POST', '/api/auth/login', {
      identifier: testStudentName.toLowerCase(),
      password: 'StudentPass@123',
    });
    assert(lowerLoginRes.status === 200 && lowerLoginRes.data.user.username === testStudentName, 'Student logs in with lowercase username (case-insensitive)');

    const upperLoginRes = await request('POST', '/api/auth/login', {
      identifier: testStudentName.toUpperCase(),
      password: 'StudentPass@123',
    });
    assert(upperLoginRes.status === 200 && upperLoginRes.data.user.username === testStudentName, 'Student logs in with uppercase username (case-insensitive)');
    studentCookie = parseCookies(upperLoginRes);

    const adminAllUsers = await request('GET', '/api/admin/users?filter=all', null, { Cookie: adminCookie });
    assert(
      adminAllUsers.status === 200 && adminAllUsers.data.users.some((u) => u.id === regRes.data.user.id),
      'Newly registered student immediately appears in Admin Console All Registered Users'
    );

    // 5. Student Session Check (Initial 0 warnings)
    const meRes = await request('GET', '/api/auth/me', null, { Cookie: studentCookie });
    assert(meRes.status === 200 && meRes.data.user.warningCount === 0, 'New student starts with warningCount = 0');

    // 8. Warning System: 1st Warning with Reason
    console.log('\n8. Testing Admin Moderation: Strike 1 Warning...');
    const warn1Res = await request('POST', '/api/admin/users', {
      targetUserId: regRes.data.user.id,
      action: 'warn',
      reason: 'Inappropriate language in notebook comment section',
    }, { Cookie: adminCookie });
    assert(warn1Res.status === 200 && warn1Res.data.warningCount === 1 && warn1Res.data.chancesRemaining === 2, 'Admin issues strike 1: warningCount=1, 2 chances remaining');

    // Verify student sees warning on /api/auth/me
    const meAfterWarn1 = await request('GET', '/api/auth/me', null, { Cookie: studentCookie });
    assert(meAfterWarn1.data.user.warningCount === 1 && meAfterWarn1.data.user.lastWarningReason.includes('Inappropriate language'), 'Student session immediately reflects warningCount=1 and exact warning reason');

    // 9. Warning System: 2nd Warning with Reason
    console.log('\n9. Testing Admin Moderation: Strike 2 Warning...');
    const warn2Res = await request('POST', '/api/admin/users', {
      targetUserId: regRes.data.user.id,
      action: 'warn',
      reason: 'Repeated disrespectful comment directed at classmate',
    }, { Cookie: adminCookie });
    assert(warn2Res.status === 200 && warn2Res.data.warningCount === 2 && warn2Res.data.chancesRemaining === 1, 'Admin issues strike 2: warningCount=2, 1 chance remaining');

    // 10. Warning System: 3rd Warning -> AUTOMATIC PERMANENT BAN
    console.log('\n10. Testing Admin Moderation: Strike 3 Automatic Ban & Email Blacklist...');
    const warn3Res = await request('POST', '/api/admin/users', {
      targetUserId: regRes.data.user.id,
      action: 'warn',
      reason: 'Spamming inappropriate images in notes',
    }, { Cookie: adminCookie });
    assert(warn3Res.status === 200 && warn3Res.data.autoBanned === true && warn3Res.data.warningCount === 3, 'Strike 3 triggers automatic permanent ban');

    // 11. Banned Student Blocked on Login with Exact Reason Displayed
    console.log('\n11. Testing Banned Login Rejection...');
    const bannedLoginRes = await request('POST', '/api/auth/login', {
      identifier: studentEmail,
      password: 'StudentPass@123',
    });
    assert(bannedLoginRes.status === 403 && bannedLoginRes.data.error.includes('automatically banned after 3 warnings'), 'Banned student is blocked from login (403) and receives exact ban reason');

    // 12. Banned Email Cannot Be Used to Register a New Account
    console.log('\n12. Testing Banned Email Registration Guard...');
    const reRegisterRes = await request('POST', '/api/auth/register', {
      username: `try_new_${Date.now().toString().slice(-4)}`,
      email: studentEmail,
      password: 'BrandNewPass@123',
      confirmPassword: 'BrandNewPass@123',
      grade: '8th Grade',
    });
    assert(reRegisterRes.status === 403 && reRegisterRes.data.error.includes('permanently banned'), 'Registration with banned email is rejected (403 permanently banned)');

    // 13. Admin Unban Student
    console.log('\n13. Testing Admin Unban Capability...');
    const unbanRes = await request('POST', '/api/admin/users', {
      targetUserId: regRes.data.user.id,
      action: 'unban',
    }, { Cookie: adminCookie });
    assert(unbanRes.status === 200 && unbanRes.data.user.isBanned === false && unbanRes.data.user.warningCount === 0, 'Admin unbans student: isBanned=false and warningCount reset to 0');

    // 14. Student Can Log In Again After Unban
    console.log('\n14. Testing Post-Unban Login...');
    const postUnbanLogin = await request('POST', '/api/auth/login', {
      identifier: studentEmail,
      password: 'StudentPass@123',
    });
    assert(postUnbanLogin.status === 200 && postUnbanLogin.data.user.isBanned === false, 'Unbanned student logs in successfully');

    // 15. Direct Ban with Short Reason Form
    console.log('\n15. Testing Admin Direct Ban with Reason...');
    const directBanRes = await request('POST', '/api/admin/users', {
      targetUserId: regRes.data.user.id,
      action: 'ban',
      reason: 'Severe violation of school conduct and community safety policy',
    }, { Cookie: adminCookie });
    assert(directBanRes.status === 200 && directBanRes.data.user.isBanned === true, 'Admin direct ban succeeds with custom reason');

    const directBannedLogin = await request('POST', '/api/auth/login', {
      identifier: studentEmail,
      password: 'StudentPass@123',
    });
    assert(directBannedLogin.status === 403 && directBannedLogin.data.error.includes('Severe violation of school conduct'), 'Login shows direct ban reason to student');

    // 16. Student Doubt & Request Hub API
    console.log('\n16. Testing Note Requests & Doubt Hub API...');
    const reqRes = await request('GET', '/api/requests');
    assert(reqRes.status === 200 && Array.isArray(reqRes.data.requests), 'Requests endpoint returns request list');

    // 17. Leaderboard & Badges API
    console.log('\n17. Testing Contributor Leaderboard & Badges API...');
    const lbRes = await request('GET', '/api/leaderboard');
    assert(lbRes.status === 200 && Array.isArray(lbRes.data.leaderboard), 'Leaderboard endpoint returns ranked students with badges');

    // 18. File Download & Upload Streamer Verification (self-cleaning temporary upload)
    console.log('\n18. Testing File Download Attachment & Streamer...');
    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/MediaBox[0 0 300 144]/Parent 2 0 R/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f\n0000000010 00000 n\n0000000053 00000 n\n0000000102 00000 n\ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n178\n%%EOF');
    const fd = new FormData();
    fd.append('title', 'Temp E2E Download Test');
    fd.append('description', 'Temporary upload for automated download verification.');
    fd.append('grade', '8th Grade');
    fd.append('category', 'Handwritten Notes');
    fd.append('subject', 'Maths');
    fd.append('chapter', 'Temp');
    fd.append('topic', 'Temp');
    fd.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'temp_e2e_test.pdf');

    const uploadResp = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: fd,
    });
    const uploadJson = await uploadResp.json();
    assert(uploadResp.status === 201 && uploadJson.resource?.id, 'Temporary test PDF upload succeeds');
    const tempResource = uploadJson.resource;
    createdResourceIds.push(tempResource.id);

    const dlRes = await request('GET', `/api/resources/${tempResource.id}/download`);
    assert(
      dlRes.status === 200 &&
      dlRes.headers['content-disposition'] &&
      dlRes.headers['content-disposition'].includes('attachment'),
      'Direct file download serves with Content-Disposition: attachment'
    );

    const streamRes = await request('GET', tempResource.fileUrl);
    assert(
      streamRes.status === 200 &&
      streamRes.headers['content-type'] === 'application/pdf',
      'Dynamic upload streamer serves PDF with application/pdf Content-Type'
    );

    const delRes = await request('DELETE', `/api/resources/${tempResource.id}`, null, { Cookie: adminCookie });
    assert(delRes.status === 200, 'Temporary test resource deleted cleanly');

    // 19. Admin Cross-User Post Deletion Power (Study Notes, Note Requests, Replies)
    console.log('\n19. Testing Admin Power to Delete Any User Post...');
    const studentBName = `studentB_${Date.now().toString().slice(-4)}`;
    const studentBEmail = `${studentBName}@gmail.com`;
    const regB = await request('POST', '/api/auth/register', {
      username: studentBName,
      email: studentBEmail,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '8th Grade',
    });
    assert(regB.status === 201, 'Second student registered for ownership test');
    createdUserIds.push(regB.data.user.id);
    const studentBCookie = parseCookies(regB);

    const studentCName = `studentC_${Date.now().toString().slice(-4)}`;
    const regC = await request('POST', '/api/auth/register', {
      username: studentCName,
      email: `${studentCName}@gmail.com`,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '8th Grade',
    });
    createdUserIds.push(regC.data.user.id);
    const studentCCookie = parseCookies(regC);

    // Student B uploads a resource & posts a note request
    const fdB = new FormData();
    fdB.append('title', 'Student B Note Post');
    fdB.append('description', 'Posted by Student B for admin deletion verification.');
    fdB.append('grade', '8th Grade');
    fdB.append('category', 'Handwritten Notes');
    fdB.append('subject', 'Physics');
    fdB.append('chapter', 'Ch 2');
    fdB.append('topic', 'Cells');
    fdB.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'student_b_note.pdf');

    const uploadBResp = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdB,
    });
    const uploadBJson = await uploadBResp.json();
    assert(uploadBResp.status === 201 && uploadBJson.resource?.id, 'Student B uploaded a study post');
    const studentBResId = uploadBJson.resource.id;
    createdResourceIds.push(studentBResId);

    const reqCreateB = await request('POST', '/api/requests', {
      title: 'Student B Note Request',
      description: 'Looking for chapter 2 notes',
      grade: '8th Grade',
      subject: 'Physics',
    }, { Cookie: studentBCookie });
    assert(reqCreateB.status === 201 && reqCreateB.data.request?.id, 'Student B created a note request');
    const studentBReqId = reqCreateB.data.request.id;

    const replyB = await request('POST', `/api/requests/${studentBReqId}/reply`, {
      content: 'Student B reply content',
    }, { Cookie: studentBCookie });
    assert(replyB.status === 200 && replyB.data.reply?.id, 'Student B replied on request');
    const studentBReplyId = replyB.data.reply.id;

    // Student C CANNOT delete Student B's posts
    const forbiddenResDel = await request('DELETE', `/api/resources/${studentBResId}`, null, { Cookie: studentCCookie });
    assert(forbiddenResDel.status === 403, 'Non-author student is blocked (403) from deleting another student post');
    const forbiddenReqDel = await request('DELETE', `/api/requests?id=${studentBReqId}`, null, { Cookie: studentCCookie });
    assert(forbiddenReqDel.status === 403, 'Non-author student is blocked (403) from deleting another student request');

    // Admin CAN delete Student B's reply, request, and study post even though they don't belong to Admin
    const adminDelReply = await request('DELETE', `/api/requests/${studentBReqId}/reply?replyId=${studentBReplyId}`, null, { Cookie: adminCookie });
    assert(adminDelReply.status === 200, 'Admin deletes another student request reply (200 OK)');
    const adminDelReq = await request('DELETE', `/api/requests?id=${studentBReqId}`, null, { Cookie: adminCookie });
    assert(adminDelReq.status === 200, 'Admin deletes another student note request (200 OK)');
    const adminDelRes = await request('DELETE', `/api/resources/${studentBResId}`, null, { Cookie: adminCookie });
    assert(adminDelRes.status === 200, 'Admin deletes another student study post (200 OK)');

    // 20. Full Website Corner Verification (MIME fallback, Image upload, Social, Search, Pages)
    console.log('\n20. Testing Every Website Corner (Uploads, Reader File Stream, Social, Search, Pages)...');
    // Upload PDF with application/octet-stream (browser fallback)
    const fdOctet = new FormData();
    fdOctet.append('title', 'Octet MIME PDF Test');
    fdOctet.append('description', 'Testing extension MIME fallback');
    fdOctet.append('grade', '9th Grade');
    fdOctet.append('category', 'Worksheet');
    fdOctet.append('subject', 'Maths');
    fdOctet.append('chapter', 'Ch 1');
    fdOctet.append('topic', 'Polynomials');
    fdOctet.append('file', new Blob([pdfBytes], { type: 'application/octet-stream' }), 'fallback_test.pdf');

    const uploadOctet = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdOctet,
    });
    const uploadOctetJson = await uploadOctet.json();
    assert(uploadOctet.status === 201 && uploadOctetJson.resource?.fileType === 'application/pdf', 'PDF upload with generic octet-stream MIME resolves to application/pdf');
    const octetId = uploadOctetJson.resource.id;
    createdResourceIds.push(octetId);

    // Verify /api/resources list omits bulky fileUrl & /api/resources/[id] points to /file
    const listRes = await request('GET', '/api/resources?grade=9th%20Grade&search=Octet');
    assert(listRes.status === 200 && listRes.data.resources.length === 1 && listRes.data.resources[0].fileUrl === undefined, 'Resource list omits raw fileUrl payload');

    const detailRes = await request('GET', `/api/resources/${octetId}`, null, { Cookie: studentCCookie });
    assert(detailRes.status === 200 && detailRes.data.resource.fileUrl === `/api/resources/${octetId}/file`, 'Resource detail returns streaming /file URL');

    const fileStream = await request('GET', `/api/resources/${octetId}/file`);
    assert(fileStream.status === 200 && fileStream.headers['content-type'] === 'application/pdf', 'Reader /file endpoint serves application/pdf cleanly');

    const badDownload = await request('GET', '/api/resources/nonexistent-id-999/download');
    assert(badDownload.status === 404, 'Non-existent download cleanly returns 404 instead of 500');

    // Like, Bookmark, Comment, Reply
    const likeRes = await request('POST', `/api/resources/${octetId}/like`, {}, { Cookie: studentCCookie });
    assert(likeRes.status === 200 && likeRes.data.liked === true, 'Like toggle works cleanly');
    const bmRes = await request('POST', `/api/resources/${octetId}/bookmark`, {}, { Cookie: studentCCookie });
    assert(bmRes.status === 200 && bmRes.data.bookmarked === true, 'Bookmark toggle works cleanly');
    const getBm = await request('GET', '/api/bookmarks', null, { Cookie: studentCCookie });
    assert(getBm.status === 200 && getBm.data.resources.some(r => r.id === octetId), 'Bookmarks list returns saved resource');

    const commentRes = await request('POST', '/api/comments', { content: 'Great notes!', resourceId: octetId }, { Cookie: studentCCookie });
    assert(commentRes.status === 201 && commentRes.data.comment?.id, 'Comment creation works cleanly');
    const delComment = await request('DELETE', `/api/comments?id=${commentRes.data.comment.id}`, null, { Cookie: adminCookie });
    assert(delComment.status === 200, 'Admin deletes student comment cleanly');

    // Search & Profile & Admin Overview (case-insensitive & partial matching)
    const userSearch = await request('GET', `/api/users/search?q=${encodeURIComponent(studentBName.toUpperCase())}`, null, { Cookie: studentCCookie });
    assert(userSearch.status === 200 && userSearch.data.users.length >= 1, 'User search endpoint matches case-insensitively');
    const partialUserSearch = await request('GET', `/api/users/search?q=${encodeURIComponent(studentBName.slice(0, 5).toUpperCase())}`, null, { Cookie: studentCCookie });
    assert(partialUserSearch.status === 200 && partialUserSearch.data.users.some(u => u.username === studentBName), 'User search matches partial uppercase substring immediately');

    const resCaseSearch = await request('GET', '/api/resources?search=oCtEt%20mAtHs', null, { Cookie: studentCCookie });
    assert(
      resCaseSearch.status === 200 && resCaseSearch.data.resources.some(r => r.id === octetId),
      'Resource search matches case-insensitive multi-word partial tokens'
    );
    const profileRes = await request('GET', `/api/users/profile?username=${encodeURIComponent(studentBName)}`, null, { Cookie: studentCCookie });
    assert(profileRes.status === 200 && profileRes.data.user?.username === studentBName, 'User profile endpoint returns stats & badges');
    const overviewRes = await request('GET', '/api/admin/overview', null, { Cookie: adminCookie });
    assert(overviewRes.status === 200 && typeof overviewRes.data.stats?.totalResources === 'number', 'Admin overview stats return cleanly');

    // Clean up octet resource via API
    await request('DELETE', `/api/resources/${octetId}`, null, { Cookie: adminCookie });

    // Verify all major frontend routes return HTTP 200
    const routesToCheck = [
      '/', '/landing', '/login', '/register', '/forgot-password',
      '/grades', '/grades/8th%20Grade', '/grades/8th%20Grade/handwritten-notes',
      '/requests', '/leaderboard', '/upload', '/search',
      '/bookmarks', '/my-uploads', '/notifications', '/settings', '/admin',
    ];
    let allRoutesOk = true;
    for (const r of routesToCheck) {
      const pageRes = await request('GET', r, null, { Cookie: adminCookie });
      if (pageRes.status !== 200) {
        console.error(`Route failed: ${r} -> HTTP ${pageRes.status}`);
        allRoutesOk = false;
      }
    }
    assert(allRoutesOk, `All ${routesToCheck.length} web routes render cleanly with HTTP 200`);

    // 21. Documents, General Files & Multi-Image-to-PDF Upload Verification
    console.log('\n21. Testing Word/Other Documents & Multi-Image-to-PDF Upload...');
    const fdDocx = new FormData();
    fdDocx.append('title', 'English Essay Draft DOCX');
    fdDocx.append('description', 'Word document study file test');
    fdDocx.append('grade', '8th Grade');
    fdDocx.append('category', 'Notebook');
    fdDocx.append('subject', 'Literature');
    fdDocx.append('chapter', 'Essay Writing');
    fdDocx.append('topic', 'Persuasive Essays');
    fdDocx.append(
      'file',
      new Blob([Buffer.from('PK\x03\x04dummy docx content')], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      'english_essay.docx'
    );

    const upDocx = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdDocx,
    });
    const upDocxJson = await upDocx.json();
    assert(upDocx.status === 201 && upDocxJson.resource?.fileName === 'english_essay.docx', 'DOCX document upload succeeds cleanly');
    createdResourceIds.push(upDocxJson.resource.id);

    const dlDocx = await request('GET', `/api/resources/${upDocxJson.resource.id}/download`);
    assert(
      dlDocx.status === 200 &&
      dlDocx.headers['content-disposition']?.includes('english_essay.docx'),
      'DOCX document downloads with original filename'
    );
    await request('DELETE', `/api/resources/${upDocxJson.resource.id}`, null, { Cookie: adminCookie });

    // Multi-image to PDF conversion test (1x1 valid PNG bytes x 2)
    const png1x1 = Buffer.from(
      '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea73581840000000049454e44ae426082',
      'hex'
    );
    const fdMultiImg = new FormData();
    fdMultiImg.append('title', 'Multi Page Notebook Photos');
    fdMultiImg.append('description', 'Two notebook pages merged into 1 PDF');
    fdMultiImg.append('grade', '8th Grade');
    fdMultiImg.append('category', 'Handwritten Notes');
    fdMultiImg.append('subject', 'Biology');
    fdMultiImg.append('chapter', 'Ch 3');
    fdMultiImg.append('topic', 'Photosynthesis');
    fdMultiImg.append('files', new Blob([png1x1], { type: 'image/png' }), 'page1.png');
    fdMultiImg.append('files', new Blob([png1x1], { type: 'image/png' }), 'page2.png');

    const upMulti = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdMultiImg,
    });
    const upMultiJson = await upMulti.json();
    assert(
      upMulti.status === 201 &&
      upMultiJson.resource?.fileType === 'application/pdf' &&
      upMultiJson.resource?.fileName?.endsWith('.pdf'),
      'Multiple images automatically convert into a single PDF on upload'
    );
    createdResourceIds.push(upMultiJson.resource.id);

    const multiStream = await request('GET', `/api/resources/${upMultiJson.resource.id}/file`);
    assert(
      multiStream.status === 200 &&
      multiStream.headers['content-type'] === 'application/pdf' &&
      typeof multiStream.data === 'string' &&
      multiStream.data.startsWith('%PDF-'),
      'Converted multi-image PDF streams valid %PDF- binary'
    );
    await request('DELETE', `/api/resources/${upMultiJson.resource.id}`, null, { Cookie: adminCookie });

    // Security check: executable files blocked
    const fdExe = new FormData();
    fdExe.append('title', 'Bad File');
    fdExe.append('description', 'Should fail');
    fdExe.append('grade', '8th Grade');
    fdExe.append('category', 'Notebook');
    fdExe.append('subject', 'Computers');
    fdExe.append('chapter', 'Ch 1');
    fdExe.append('topic', 'Security');
    fdExe.append('file', new Blob([Buffer.from('MZ')], { type: 'application/octet-stream' }), 'virus.exe');
    const upExe = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdExe,
    });
    assert(upExe.status === 400, 'Executable .exe file is safely rejected (400)');

    console.log('\n--- SUITE 22: Resource Edit (PATCH), Upload Token, & Real Card States ---');
    const tokRes = await request('GET', '/api/upload-token', null, { Cookie: studentBCookie });
    assert(tokRes.status === 200 && typeof tokRes.data.blobEnabled === 'boolean', 'Upload token status endpoint responds cleanly');

    const fdEdit = new FormData();
    fdEdit.append('title', 'Original Algebraic Formulas');
    fdEdit.append('description', 'Editable study sheet');
    fdEdit.append('grade', '8th Grade');
    fdEdit.append('category', 'Handwritten Notes');
    fdEdit.append('subject', 'Maths');
    fdEdit.append('chapter', 'Ch 1');
    fdEdit.append('topic', 'Identities');
    fdEdit.append('file', new Blob([Buffer.from('formula sheet v1')], { type: 'text/plain' }), 'algebra.txt');
    const upEditRes = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdEdit,
    });
    const upEditJson = await upEditRes.json();
    const editResId = upEditJson.resource?.id;
    assert(upEditRes.status === 201 && editResId, 'Uploaded resource for edit & like state verification');
    if (editResId) createdResourceIds.push(editResId);

    const patchRes = await request(
      'PATCH',
      `/api/resources/${editResId}`,
      {
        title: 'Updated Algebraic Formulas v2',
        chapter: 'Ch 2',
      },
      { Cookie: studentBCookie }
    );
    assert(
      patchRes.status === 200 && patchRes.data.resource?.title === 'Updated Algebraic Formulas v2',
      'Author can PATCH uploaded note metadata'
    );

    const nonDocxPreview = await request('GET', `/api/resources/${editResId}/preview-docx`);
    assert(nonDocxPreview.status === 400, 'Non-docx resource safely returns 400 from preview-docx');

    // OpenGraph SSR HTML check
    const ogRes = await request('GET', `/resource/${editResId}`);
    assert(
      ogRes.status === 200 &&
      typeof ogRes.data === 'string' &&
      ogRes.data.includes('Updated Algebraic Formulas v2'),
      'Resource detail SSR metadata includes OpenGraph title for link previews'
    );

    // Like & Bookmark state reflected in list APIs (without leaking fileUrl)
    await request('POST', `/api/resources/${editResId}/like`, null, { Cookie: studentBCookie });
    await request('POST', `/api/resources/${editResId}/bookmark`, null, { Cookie: studentBCookie });
    const listCheck = await request('GET', '/api/resources?limit=10', null, { Cookie: studentBCookie });
    const matchedCard = (listCheck.data.resources || []).find((r) => r.id === editResId);
    assert(
      matchedCard && matchedCard.isLiked === true && matchedCard.isBookmarked === true && matchedCard.fileUrl === undefined,
      'GET /api/resources returns real isLiked/isBookmarked state while keeping fileUrl omitted'
    );

    console.log('\n--- SUITE 23: Helpful Solutions (+15 pts) & Linked Note Requests ---');
    const cmtHelp = await request(
      'POST',
      '/api/comments',
      { resourceId: editResId, content: 'Great formula derivation tip!' },
      { Cookie: adminCookie }
    );
    const helpCmtId = cmtHelp.data.comment?.id;
    assert(cmtHelp.status === 201 && helpCmtId, 'Comment created for Helpful Solution test');

    // Author cannot mark their own comment as helpful
    const selfVoteCmt = await request(
      'POST',
      '/api/comments/helpful',
      { commentId: helpCmtId },
      { Cookie: adminCookie }
    );
    assert(selfVoteCmt.status === 403, 'Comment author is blocked (403) from voting own comment helpful');

    // Create 3 additional test voters (plus studentB and studentC = 5 other people)
    const extraVoterCookies = [studentBCookie, studentCCookie];
    for (let v = 1; v <= 3; v++) {
      const vName = `voter_${v}_${Date.now().toString().slice(-4)}`;
      const vReg = await request('POST', '/api/auth/register', {
        username: vName,
        email: `${vName}@gmail.com`,
        password: 'VoterPass@123',
        confirmPassword: 'VoterPass@123',
        grade: '8th Grade',
      });
      createdUserIds.push(vReg.data.user.id);
      extraVoterCookies.push(parseCookies(vReg));
    }

    // Votes 1..4 should NOT unlock isHelpfulSolution yet
    for (let i = 0; i < 4; i++) {
      const voteRes = await request(
        'POST',
        '/api/comments/helpful',
        { commentId: helpCmtId },
        { Cookie: extraVoterCookies[i] }
      );
      assert(
        voteRes.status === 200 && voteRes.data.helpfulVotesCount === i + 1 && voteRes.data.isHelpfulSolution === false,
        `Peer vote ${i + 1}/5 keeps Helpful Solution badge locked (< 5 peers)`
      );
    }

    // 5th unique peer vote unlocks isHelpfulSolution & Doubt Solver badge
    const fifthVoteRes = await request(
      'POST',
      '/api/comments/helpful',
      { commentId: helpCmtId },
      { Cookie: extraVoterCookies[4] }
    );
    assert(
      fifthVoteRes.status === 200 &&
      fifthVoteRes.data.helpfulVotesCount === 5 &&
      fifthVoteRes.data.isHelpfulSolution === true,
      '5th unique peer vote unlocks Helpful Solution badge (5/5)'
    );

    const reqCreate = await request(
      'POST',
      '/api/requests',
      {
        title: 'Need Algebra Ch 2 Notes',
        grade: '8th Grade',
        subject: 'Maths',
        chapter: 'Ch 2',
      },
      { Cookie: studentBCookie }
    );
    const createdReqId = reqCreate.data.request?.id;
    assert(reqCreate.status === 201 && createdReqId, 'Note request created for reply linking');

    const replyLinkRes = await request(
      'POST',
      `/api/requests/${createdReqId}/reply`,
      {
        content: 'Here is the updated algebra formula sheet!',
        resourceId: editResId,
      },
      { Cookie: adminCookie }
    );
    const createdReplyId = replyLinkRes.data.reply?.id;
    assert((replyLinkRes.status === 200 || replyLinkRes.status === 201) && createdReplyId, 'Reply attached existing resourceId');

    const selfReplyVote = await request(
      'POST',
      `/api/requests/${createdReqId}/reply/helpful`,
      { responseId: createdReplyId },
      { Cookie: adminCookie }
    );
    assert(selfReplyVote.status === 403, 'Reply author is blocked (403) from voting own reply helpful');

    const helpReplyRes = await request(
      'POST',
      `/api/requests/${createdReqId}/reply/helpful`,
      { responseId: createdReplyId },
      { Cookie: studentBCookie }
    );
    assert(
      helpReplyRes.status === 200 &&
      helpReplyRes.data.helpfulVotesCount === 1 &&
      helpReplyRes.data.isHelpfulSolution === false,
      'Single peer vote on reply increments count (1/5) without prematurely unlocking badge'
    );

    const reqListRes = await request('GET', '/api/requests?grade=8th%20Grade');
    const foundReq = (reqListRes.data.requests || []).find((r) => r.id === createdReqId);
    assert(
      foundReq && foundReq.responses?.[0]?.linkedResource?.id === editResId,
      'GET /api/requests resolves linkedResource details on request replies'
    );

    const lbHelpfulRes = await request('GET', '/api/leaderboard');
    const helpfulAwarded = (lbHelpfulRes.data.leaderboard || []).some(
      (u) => u.helpfulCount >= 1 && (u.badges || []).some((b) => b.id === 'verified_problem_solver')
    );
    assert(
      helpfulAwarded,
      'Leaderboard awards Doubt Solver badge & points once 5 peers vote helpful'
    );

    // Cleanup request & resource created in Suites 22-23
    if (createdReqId) {
      await request('DELETE', `/api/requests?id=${createdReqId}`, null, { Cookie: studentBCookie });
    }
    await request('DELETE', `/api/resources/${editResId}`, null, { Cookie: adminCookie });

    console.log('\n--- SUITE 24: Personal Study Hub CRUD (Empty-First Student Tracker) ---');
    const hubEmpty = await request('GET', '/api/study-hub', null, { Cookie: studentBCookie });
    assert(
      hubEmpty.status === 200 &&
      Array.isArray(hubEmpty.data.exams) && hubEmpty.data.exams.length === 0 &&
      Array.isArray(hubEmpty.data.tasks) && hubEmpty.data.tasks.length === 0,
      'Personal Study Hub starts completely empty for new student accounts'
    );

    const examAdd = await request(
      'POST',
      '/api/study-hub',
      { kind: 'exam', title: 'Unit Test 2', subject: 'Physics', examDate: '2026-12-20' },
      { Cookie: studentBCookie }
    );
    const taskAdd = await request(
      'POST',
      '/api/study-hub',
      { kind: 'task', title: 'Revise Ch 3 Atoms', subject: 'Chemistry' },
      { Cookie: studentBCookie }
    );
    assert(examAdd.status === 201 && taskAdd.status === 201, 'Personal Study Hub creates exam and revision task');

    const taskToggle = await request(
      'PATCH',
      '/api/study-hub',
      { id: taskAdd.data.task.id, isDone: true },
      { Cookie: studentBCookie }
    );
    assert(taskToggle.status === 200 && taskToggle.data.task?.isDone === true, 'Revision task toggles done state');

    const examDel = await request(
      'DELETE',
      `/api/study-hub?kind=exam&id=${examAdd.data.exam.id}`,
      null,
      { Cookie: studentBCookie }
    );
    const taskDel = await request(
      'DELETE',
      `/api/study-hub?kind=task&id=${taskAdd.data.task.id}`,
      null,
      { Cookie: studentBCookie }
    );
    assert(examDel.status === 200 && taskDel.status === 200, 'Personal Study Hub deletes exam & task cleanly');

    // Grade-scoped subjects check: Commerce/Economics/PE rejected on 8th Grade, allowed on 9th & 10th Grade
    const juniorCommerce = await request(
      'POST',
      '/api/requests',
      { title: 'Invalid Commerce Request', grade: '8th Grade', subject: 'Commerce' },
      { Cookie: studentBCookie }
    );
    assert(juniorCommerce.status === 400, 'Commerce is blocked for 8th Grade (400)');

    const juniorPE = await request(
      'POST',
      '/api/requests',
      { title: 'Invalid PE Request', grade: '8th Grade', subject: 'PE' },
      { Cookie: studentBCookie }
    );
    assert(juniorPE.status === 400, 'PE is blocked for 8th Grade (400)');

    const seniorEco = await request(
      'POST',
      '/api/requests',
      { title: '9th Grade Economics Demand Notes', grade: '9th Grade', subject: 'Economics' },
      { Cookie: studentBCookie }
    );
    assert(seniorEco.status === 201 && seniorEco.data.request?.id, 'Economics is allowed for 9th Grade (201)');
    if (seniorEco.data.request?.id) {
      await request('DELETE', `/api/requests?id=${seniorEco.data.request.id}`, null, { Cookie: studentBCookie });
    }

    const peReq = await request(
      'POST',
      '/api/requests',
      { title: 'PE Sports Rules & Fitness Notes', grade: '10th Grade', subject: 'PE' },
      { Cookie: studentBCookie }
    );
    assert(peReq.status === 201 && peReq.data.request?.id, 'PE subject is allowed for 10th Grade (201)');
    if (peReq.data.request?.id) {
      await request('DELETE', `/api/requests?id=${peReq.data.request.id}`, null, { Cookie: studentBCookie });
    }

    console.log('\n--- SUITE 25: AI Study Relevance Scanner, Admin Check Queue & Auto-Warning ---');
    const fdOffTopic = new FormData();
    fdOffTopic.append('title', 'Valorant Meme Compilation & Gaming Clips');
    fdOffTopic.append('description', 'Funny minecraft prank and tiktok gaming memes');
    fdOffTopic.append('grade', '8th Grade');
    fdOffTopic.append('category', 'Notebook');
    fdOffTopic.append('subject', 'Computers');
    fdOffTopic.append('chapter', 'Gaming');
    fdOffTopic.append('topic', 'Memes');
    fdOffTopic.append('file', new Blob([Buffer.from('Subscribe to my gaming channel memes lol')], { type: 'text/plain' }), 'gaming_memes.txt');

    const offTopicRes = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdOffTopic,
    });
    const offTopicJson = await offTopicRes.json();
    const flaggedId = offTopicJson.resource?.id;
    assert(
      offTopicRes.status === 202 &&
      offTopicJson.pendingReview === true &&
      offTopicJson.aiScan?.isStudyRelated === false &&
      offTopicJson.resource?.moderationStatus === 'PENDING_ADMIN_REVIEW',
      'AI flags non-study upload (202) and routes it to Admin Review Queue'
    );
    if (flaggedId) createdResourceIds.push(flaggedId);

    const pubListAfterFlag = await request('GET', '/api/resources?limit=50', null, { Cookie: studentCCookie });
    assert(
      !(pubListAfterFlag.data.resources || []).some((r) => r.id === flaggedId),
      'AI-flagged upload is hidden from public student feeds while pending review'
    );

    const peerBlockDetail = await request('GET', `/api/resources/${flaggedId}`, null, { Cookie: studentCCookie });
    assert(peerBlockDetail.status === 403, 'Other students cannot view pending AI-flagged upload (403)');

    const adminQueue = await request('GET', '/api/admin/pending-reviews', null, { Cookie: adminCookie });
    assert(
      adminQueue.status === 200 &&
      (adminQueue.data.pendingResources || []).some((r) => r.id === flaggedId && Boolean(r.aiFlagReason)),
      'Admin Review Queue shows the AI-flagged upload and explanation'
    );

    const rejectWarnRes = await request(
      'POST',
      '/api/admin/pending-reviews',
      {
        resourceId: flaggedId,
        decision: 'reject_warn',
        reason: 'Confirmed not related to school or studies.',
      },
      { Cookie: adminCookie }
    );
    assert(
      rejectWarnRes.status === 200 &&
      rejectWarnRes.data.warningIssued === true &&
      rejectWarnRes.data.warningCount === 1,
      'Admin rejecting non-study upload automatically issues a moderation warning to uploader'
    );

    const warnedMe = await request('GET', '/api/auth/me', null, { Cookie: studentBCookie });
    assert(
      warnedMe.data.user?.warningCount === 1 &&
      warnedMe.data.user?.lastWarningReason?.includes('not related to school'),
      'Flagged student session reflects the new warning immediately'
    );

    const removeStrikeRes = await request(
      'POST',
      '/api/admin/users',
      {
        targetUserId: regB.data.user.id,
        action: 'remove_warning',
      },
      { Cookie: adminCookie }
    );
    assert(
      removeStrikeRes.status === 200 && removeStrikeRes.data.warningCount === 0,
      'Admin can remove 1 warning strike cleanly (1/3 -> 0/3)'
    );
    const clearedMe = await request('GET', '/api/auth/me', null, { Cookie: studentBCookie });
    assert(
      clearedMe.data.user?.warningCount === 0 && clearedMe.data.user?.lastWarningReason === null,
      'Student session reflects removed warning strike immediately'
    );

    // Second AI-flagged case where Admin overrides & approves as study material
    const fdFalsePos = new FormData();
    fdFalsePos.append('title', 'Geometry & Minecraft Pixel Art Ratios');
    fdFalsePos.append('description', 'Proportion scaling classroom math activity');
    fdFalsePos.append('grade', '8th Grade');
    fdFalsePos.append('category', 'Worksheet');
    fdFalsePos.append('subject', 'Maths');
    fdFalsePos.append('chapter', 'Ch 5 Ratios');
    fdFalsePos.append('topic', 'Proportional Scale');
    fdFalsePos.append('file', new Blob([Buffer.from('Ratio scaling 1:16 worksheet exercises')], { type: 'text/plain' }), 'scale_math.txt');

    const fpUpload = await fetch(`${BASE_URL}/api/resources/upload`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdFalsePos,
    });
    const fpJson = await fpUpload.json();
    const fpId = fpJson.resource?.id;
    assert(fpUpload.status === 202 && fpId, 'Borderline upload held for Admin check (202)');
    if (fpId) createdResourceIds.push(fpId);

    const approveFp = await request(
      'POST',
      '/api/admin/pending-reviews',
      { resourceId: fpId, decision: 'approve' },
      { Cookie: adminCookie }
    );
    assert(approveFp.status === 200 && approveFp.data.approved === true, 'Admin can approve a valid study upload');

    const pubListAfterApprove = await request('GET', '/api/resources?limit=50', null, { Cookie: studentCCookie });
    assert(
      (pubListAfterApprove.data.resources || []).some((r) => r.id === fpId),
      'Approved upload immediately appears in public study feeds'
    );
    await request('DELETE', `/api/resources/${fpId}`, null, { Cookie: adminCookie });

    console.log('\n--- SUITE 26: Image File Upload Profile Picture (No External URLs) ---');
    const urlReject = await request(
      'POST',
      '/api/users/update-profile',
      { avatarUrl: 'https://example.com/random-pic.png', bio: 'Testing' },
      { Cookie: studentBCookie }
    );
    assert(urlReject.status === 400, 'External link URLs are rejected for profile pictures (400)');

    const fdPfp = new FormData();
    fdPfp.append('bio', 'Science student');
    fdPfp.append('file', new Blob([png1x1], { type: 'image/png' }), 'my_avatar.png');
    const pfpUploadRes = await fetch(`${BASE_URL}/api/users/update-profile`, {
      method: 'POST',
      headers: { Cookie: studentBCookie },
      body: fdPfp,
    });
    const pfpJson = await pfpUploadRes.json();
    assert(
      pfpUploadRes.status === 200 &&
      typeof pfpJson.user?.avatarUrl === 'string' &&
      pfpJson.user.avatarUrl.startsWith('data:image/png;base64,'),
      'Uploading a PNG image file saves permanently as profile picture'
    );

    const clearPfp = await request(
      'POST',
      '/api/users/update-profile',
      { avatarUrl: '' },
      { Cookie: studentBCookie }
    );
    assert(
      clearPfp.status === 200 && clearPfp.data.user?.avatarUrl === null,
      'Student can remove uploaded profile picture back to initial badge'
    );

    console.log('\n--- SUITE 27: Automated Email Verification & Admin Email Settings ---');
    const emailCfgRes = await request('GET', '/api/admin/email-settings', null, { Cookie: adminCookie });
    assert(
      emailCfgRes.status === 200 &&
      typeof emailCfgRes.data.verificationActive === 'boolean' &&
      ['database', 'env', 'none'].includes(emailCfgRes.data.source),
      'Admin email settings API returns verificationActive and persistent source'
    );

    const { PrismaClient: E2EPrisma } = require('@prisma/client');
    const ep = new E2EPrisma();
    const pendingEmail = `verify_e2e_${Date.now()}@gmail.com`;
    const pendingUser = await ep.user.create({
      data: {
        username: `VerifyUser_${Date.now().toString().slice(-4)}`,
        email: pendingEmail,
        passwordHash: 'dummyhash',
        grade: '9th Grade',
        role: 'STUDENT',
        isVerified: false,
        verificationToken: '654321',
      },
    });
    createdUserIds.push(pendingUser.id);
    await ep.$disconnect();

    const badVerify = await request('POST', '/api/auth/verify', {
      email: pendingEmail,
      code: '000000',
    });
    assert(badVerify.status === 400, 'Wrong 6-digit verification code is rejected (400)');

    const goodVerify = await request('POST', '/api/auth/verify', {
      email: pendingEmail,
      code: '654321',
    });
    assert(
      goodVerify.status === 200 &&
      goodVerify.data.success === true &&
      goodVerify.data.user?.isVerified === true &&
      parseCookies(goodVerify).includes('padho_session='),
      'Valid 6-digit code verifies account and issues persistent session cookie'
    );

    const verifyPageRes = await request('GET', `/verify?email=${encodeURIComponent(pendingEmail)}`);
    assert(verifyPageRes.status === 200, 'Verification page renders cleanly with HTTP 200');

    // Simulate invalid/broken SMTP settings -> registration fails open cleanly within timeout instead of hanging
    // Snapshot existing AppSetting email rows so running tests NEVER wipes saved production keys!
    const ep2 = new E2EPrisma();
    const emailKeys = ['email_gmail_user', 'email_gmail_app_password', 'email_verification_enabled'];
    const priorEmailSettings = await ep2.appSetting.findMany({ where: { key: { in: emailKeys } } });

    await ep2.appSetting.upsert({ where: { key: 'email_gmail_user' }, update: { value: 'invalid@gmail.com' }, create: { key: 'email_gmail_user', value: 'invalid@gmail.com' } });
    await ep2.appSetting.upsert({ where: { key: 'email_gmail_app_password' }, update: { value: 'wrongpassword1234' }, create: { key: 'email_gmail_app_password', value: 'wrongpassword1234' } });
    await ep2.appSetting.upsert({ where: { key: 'email_verification_enabled' }, update: { value: 'true' }, create: { key: 'email_verification_enabled', value: 'true' } });
    const t0 = Date.now();
    const failOpenName = `FailOpen_${Date.now().toString().slice(-4)}`;
    const failOpenReg = await request('POST', '/api/auth/register', {
      username: failOpenName,
      email: `${failOpenName.toLowerCase()}@gmail.com`,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '8th Grade',
    });
    const elapsedMs = Date.now() - t0;
    if (failOpenReg.data?.user?.id) createdUserIds.push(failOpenReg.data.user.id);

    // Test Pause preserves saved credentials & 1-click Resume re-enables cleanly
    const pauseRes = await request('DELETE', '/api/admin/email-settings', null, { Cookie: adminCookie });
    const resumeRes = await request('POST', '/api/admin/email-settings', { enableOnly: true }, { Cookie: adminCookie });
    assert(
      pauseRes.status === 200 &&
      pauseRes.data.configured === true &&
      pauseRes.data.verificationActive === false &&
      resumeRes.status === 200 &&
      resumeRes.data.verificationActive === true,
      'Pausing email verification preserves saved credentials for 1-click Resume'
    );

    // Restore exact original email settings snapshot
    await ep2.appSetting.deleteMany({ where: { key: { in: emailKeys } } });
    for (const row of priorEmailSettings) {
      await ep2.appSetting.create({ data: { key: row.key, value: row.value } });
    }
    await ep2.$disconnect();
    assert(
      failOpenReg.status === 201 && failOpenReg.data.user?.isVerified === true && elapsedMs < 8000,
      `Registration fails open cleanly in ${elapsedMs}ms when SMTP rejects/times out (no connection drop)`
    );

    // 28. Live Active Users Presence Tracking (Online Now vs All Non-Banned)
    console.log('\n28. Testing Live Active Users Presence (Heartbeat & Logout)...');
    const onlineName = `OnlineNow_${Date.now().toString().slice(-4)}`;
    const onlineReg = await request('POST', '/api/auth/register', {
      username: onlineName,
      email: `${onlineName.toLowerCase()}@gmail.com`,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '9th Grade',
    });
    const onlineUserId = onlineReg.data?.user?.id;
    const onlineCookie = parseCookies(onlineReg);
    if (onlineUserId) createdUserIds.push(onlineUserId);

    const hbRes = await request('POST', '/api/auth/heartbeat', {}, { Cookie: onlineCookie });
    assert(hbRes.status === 200 && hbRes.data.ok === true, 'Authenticated heartbeat updates live presence timestamp');

    const onlineListRes = await request('GET', '/api/admin/users?filter=online', null, { Cookie: adminCookie });
    const onlineOverviewRes = await request('GET', '/api/admin/overview', null, { Cookie: adminCookie });
    assert(
      onlineListRes.status === 200 &&
      (onlineListRes.data.users || []).some((u) => u.id === onlineUserId) &&
      onlineOverviewRes.data?.stats?.activeUsersCount >= 1,
      'Admin Active Users (filter=online) and overview activeUsersCount include currently active user'
    );

    await request('POST', '/api/auth/logout', {}, { Cookie: onlineCookie });
    const afterLogoutOnline = await request('GET', '/api/admin/users?filter=online', null, { Cookie: adminCookie });
    assert(
      afterLogoutOnline.status === 200 &&
      !(afterLogoutOnline.data.users || []).some((u) => u.id === onlineUserId),
      'Logged-out user is immediately removed from live Active Users list'
    );

    // Verify stale activity (> 3 min ago) is excluded from filter=online while retained in filter=active
    const ep3 = new E2EPrisma();
    await ep3.user.update({
      where: { id: onlineUserId },
      data: { lastActiveAt: new Date(Date.now() - 10 * 60 * 1000) },
    });
    await ep3.$disconnect();
    const staleOnlineRes = await request('GET', '/api/admin/users?filter=online', null, { Cookie: adminCookie });
    const directoryActiveRes = await request('GET', '/api/admin/users?filter=active', null, { Cookie: adminCookie });
    assert(
      !(staleOnlineRes.data.users || []).some((u) => u.id === onlineUserId) &&
      (directoryActiveRes.data.users || []).some((u) => u.id === onlineUserId),
      'Stale user (>3m idle) is excluded from live Active Users while retained in Not Banned directory'
    );

    // 29. Peer Verified Topper Badge Threshold (at least 10 posts with 10+ likes each)
    console.log('\n29. Testing Peer Verified Topper Badge Threshold (10+ posts with 10+ likes each)...');
    const ep4 = new E2EPrisma();
    const stamp = Date.now().toString().slice(-5);
    const topperName = `TopperCandidate_${stamp}`;
    const topperAuthor = await ep4.user.create({
      data: {
        username: topperName,
        email: `${topperName.toLowerCase()}@gmail.com`,
        passwordHash: 'dummyhash',
        grade: '10th Grade',
        role: 'STUDENT',
        isVerified: true,
      },
    });
    createdUserIds.push(topperAuthor.id);

    const likers = [];
    for (let i = 0; i < 10; i++) {
      const l = await ep4.user.create({
        data: {
          username: `PeerLiker_${stamp}_${i}`,
          email: `peerliker_${stamp}_${i}@gmail.com`,
          passwordHash: 'dummyhash',
          grade: '10th Grade',
          role: 'STUDENT',
          isVerified: true,
        },
      });
      createdUserIds.push(l.id);
      likers.push(l);
    }

    const createTestPost = async (idx) => {
      const r = await ep4.resource.create({
        data: {
          title: `Topper Test Sheet ${idx} (${stamp})`,
          description: 'Physics derivations and formulas for board revision',
          grade: '10th Grade',
          category: 'Formula Sheets',
          subject: 'Physics',
          chapter: 'Chapter 1',
          topic: 'Optics',
          fileUrl: 'data:application/pdf;base64,JVBERi0=',
          fileName: `sheet_${idx}.pdf`,
          fileType: 'application/pdf',
          fileSize: 128,
          authorGradeAtPublish: '10th Grade',
          authorId: topperAuthor.id,
          moderationStatus: 'APPROVED',
        },
      });
      createdResourceIds.push(r.id);
      return r;
    };

    const hasTopperBadge = async () => {
      const [lbRes, profRes] = await Promise.all([
        request('GET', '/api/leaderboard'),
        request('GET', `/api/users/profile?username=${encodeURIComponent(topperName)}`, null, { Cookie: adminCookie }),
      ]);
      const lbEntry = (lbRes.data?.leaderboard || []).find((u) => u.id === topperAuthor.id);
      const lbHas = Boolean(lbEntry?.badges?.some((b) => b.id === 'peer_verified_topper'));
      const profHas = Boolean(profRes.data?.user?.badges?.some((b) => b.id === 'peer_verified_topper'));
      return { lbStatus: lbRes.status, profStatus: profRes.status, lbHas, profHas };
    };

    // Case A: 1 post liked once -> NO badge
    const post0 = await createTestPost(0);
    await ep4.like.create({ data: { userId: likers[0].id, resourceId: post0.id } });
    const afterOneLike = await hasTopperBadge();
    assert(
      afterOneLike.lbStatus === 200 && afterOneLike.profStatus === 200 && !afterOneLike.lbHas && !afterOneLike.profHas,
      'User with 1 post liked once does NOT receive Peer Verified Topper'
    );

    // Case B: Bring post 0 to 10 likes, and create posts 1..8 with 10 likes each (9 posts total) + post 9 with 9 likes -> STILL NO badge
    for (let j = 1; j < 10; j++) {
      await ep4.like.create({ data: { userId: likers[j].id, resourceId: post0.id } });
    }
    for (let idx = 1; idx < 9; idx++) {
      const p = await createTestPost(idx);
      await ep4.like.createMany({
        data: likers.map((l) => ({ userId: l.id, resourceId: p.id })),
      });
    }
    const post9 = await createTestPost(9);
    await ep4.like.createMany({
      data: likers.slice(0, 9).map((l) => ({ userId: l.id, resourceId: post9.id })),
    });
    const beforeTenthPostHitsTen = await hasTopperBadge();
    assert(
      beforeTenthPostHitsTen.lbStatus === 200 && beforeTenthPostHitsTen.profStatus === 200 && !beforeTenthPostHitsTen.lbHas && !beforeTenthPostHitsTen.profHas,
      'User with 9 posts at 10+ likes and 10th post at 9 likes does NOT receive Peer Verified Topper yet'
    );

    // Case C: Add 10th like on 10th post -> Badge UNLOCKED on both leaderboard and profile!
    await ep4.like.create({ data: { userId: likers[9].id, resourceId: post9.id } });
    await ep4.$disconnect();
    const afterTenPosts = await hasTopperBadge();
    assert(
      afterTenPosts.lbStatus === 200 && afterTenPosts.profStatus === 200 && afterTenPosts.lbHas && afterTenPosts.profHas,
      'User with 10 approved posts having 10+ likes each unlocks Peer Verified Topper on leaderboard & profile'
    );

    // 30. Admin Private Notes (Strictly Restricted to Own Admin Account)
    console.log('\n30. Testing Admin Private Notes (Strict Self-Only Isolation)...');
    const unauthNotes = await request('GET', '/api/admin/notes');
    assert(unauthNotes.status === 401, 'Unauthenticated access to /api/admin/notes is blocked (401)');

    const studentNotesTestName = `NotesBlock_${Date.now().toString().slice(-4)}`;
    const studentNotesReg = await request('POST', '/api/auth/register', {
      username: studentNotesTestName,
      email: `${studentNotesTestName.toLowerCase()}@gmail.com`,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '8th Grade',
    });
    if (studentNotesReg.data?.user?.id) createdUserIds.push(studentNotesReg.data.user.id);
    const nonAdminCookie = parseCookies(studentNotesReg);

    const studentNotesGet = await request('GET', '/api/admin/notes', null, { Cookie: nonAdminCookie });
    const studentNotesPost = await request(
      'POST',
      '/api/admin/notes',
      { title: 'Hack', content: 'Should fail' },
      { Cookie: nonAdminCookie }
    );
    assert(
      studentNotesGet.status === 403 && studentNotesPost.status === 403,
      'Students are blocked (403) from reading or creating private admin notes'
    );

    const createNoteRes = await request(
      'POST',
      '/api/admin/notes',
      {
        title: 'Gmail App Password Backup',
        content: 'abcd efgh ijkl mnop',
        isSensitive: true,
      },
      { Cookie: adminCookie }
    );
    const createdNoteId = createNoteRes.data?.note?.id;
    assert(
      createNoteRes.status === 201 && createdNoteId && createNoteRes.data.note.isSensitive === true,
      'Admin creates a masked private note successfully (201)'
    );

    // Second separate admin must NOT be able to view, edit, or delete Adhrit's private note
    const otherAdminName = `OtherAdmin_${Date.now().toString().slice(-4)}`;
    const otherAdminReg = await request('POST', '/api/auth/register', {
      username: otherAdminName,
      email: `${otherAdminName.toLowerCase()}@gmail.com`,
      password: 'AdminPass@123',
      confirmPassword: 'AdminPass@123',
      grade: '10th Grade',
    });
    const otherAdminId = otherAdminReg.data?.user?.id;
    if (otherAdminId) createdUserIds.push(otherAdminId);
    const ep5 = new E2EPrisma();
    await ep5.user.update({ where: { id: otherAdminId }, data: { role: 'ADMIN' } });
    await ep5.$disconnect();
    const otherAdminLogin = await request('POST', '/api/auth/login', {
      identifier: otherAdminName,
      password: 'AdminPass@123',
    });
    const otherAdminCookie = parseCookies(otherAdminLogin);

    const otherAdminList = await request('GET', '/api/admin/notes', null, { Cookie: otherAdminCookie });
    const otherAdminPatch = await request(
      'PATCH',
      '/api/admin/notes',
      { id: createdNoteId, title: 'Hijack', content: 'Hijacked' },
      { Cookie: otherAdminCookie }
    );
    const otherAdminDel = await request('DELETE', `/api/admin/notes?id=${createdNoteId}`, null, {
      Cookie: otherAdminCookie,
    });
    assert(
      otherAdminList.status === 200 &&
      !(otherAdminList.data.notes || []).some((n) => n.id === createdNoteId) &&
      otherAdminPatch.status === 403 &&
      otherAdminDel.status === 403,
      'Another admin account cannot read, edit (403), or delete (403) a private note belonging to someone else'
    );

    // Owner admin can read, update, and delete his own note
    const ownerList = await request('GET', '/api/admin/notes', null, { Cookie: adminCookie });
    const ownerPatch = await request(
      'PATCH',
      '/api/admin/notes',
      { id: createdNoteId, title: 'Gmail App Password Backup (Updated)', content: 'zyxw vuts rqpo nmlk' },
      { Cookie: adminCookie }
    );
    const ownerDelete = await request('DELETE', `/api/admin/notes?id=${createdNoteId}`, null, {
      Cookie: adminCookie,
    });
    const afterDeleteList = await request('GET', '/api/admin/notes', null, { Cookie: adminCookie });
    assert(
      (ownerList.data.notes || []).some((n) => n.id === createdNoteId && n.content === 'abcd efgh ijkl mnop') &&
      ownerPatch.status === 200 &&
      ownerPatch.data.note.content === 'zyxw vuts rqpo nmlk' &&
      ownerDelete.status === 200 &&
      !(afterDeleteList.data.notes || []).some((n) => n.id === createdNoteId),
      'Owner admin reads, updates, and deletes his own private note cleanly'
    );

    // 31. 10 New Interesting Badges Verification (Subject Mastery, Habits & Community)
    console.log('\n31. Testing 10 New Student Badges Across Leaderboard & Profile...');
    const ep6 = new E2EPrisma();
    const badgeStamp = Date.now().toString().slice(-5);
    const allRounderName = `Polymath_${badgeStamp}`;
    const allRounder = await ep6.user.create({
      data: {
        username: allRounderName,
        email: `${allRounderName.toLowerCase()}@gmail.com`,
        passwordHash: 'dummyhash',
        grade: '10th Grade',
        role: 'STUDENT',
        isVerified: true,
      },
    });
    createdUserIds.push(allRounder.id);

    // Night-owl timestamp: 17:30 UTC === 23:00 IST (11 PM IST)
    const nightOwlTime = new Date('2026-12-15T17:30:00.000Z');
    const uploadsSpec = [
      { subject: 'Computers', grade: '10th Grade', category: 'Handwritten Notes', downloadsCount: 15, createdAt: nightOwlTime },
      { subject: 'AI', grade: '10th Grade', category: 'Handwritten Notes', downloadsCount: 10 },
      { subject: 'Hindi', grade: '9th Grade', category: 'Handwritten Notes', downloadsCount: 0 },
      { subject: 'Literature', grade: '9th Grade', category: 'Notebook', downloadsCount: 0 },
      { subject: 'History', grade: '8th Grade', category: 'Notebook', downloadsCount: 0 },
      { subject: 'Economics', grade: '10th Grade', category: 'Worksheet', downloadsCount: 0 },
    ];
    const badgeResources = [];
    for (let i = 0; i < uploadsSpec.length; i++) {
      const spec = uploadsSpec[i];
      const r = await ep6.resource.create({
        data: {
          title: `Badge Mastery ${spec.subject} ${i} (${badgeStamp})`,
          description: 'Comprehensive study guide for badge verification',
          grade: spec.grade,
          category: spec.category,
          subject: spec.subject,
          chapter: 'Chapter 1',
          topic: spec.subject,
          fileUrl: 'data:application/pdf;base64,JVBERi0=',
          fileName: `badge_${i}.pdf`,
          fileType: 'application/pdf',
          fileSize: 128,
          authorGradeAtPublish: '10th Grade',
          authorId: allRounder.id,
          moderationStatus: 'APPROVED',
          downloadsCount: spec.downloadsCount,
          ...(spec.createdAt ? { createdAt: spec.createdAt } : {}),
        },
      });
      createdResourceIds.push(r.id);
      badgeResources.push(r);
    }

    // 5 bookmarks -> Archive Vault Keeper
    for (let i = 0; i < 5; i++) {
      await ep6.bookmark.create({ data: { userId: allRounder.id, resourceId: badgeResources[i].id } });
    }

    // 3 Doubt Hub replies -> Quest Responder
    const dummyReq = await ep6.noteRequest.create({
      data: {
        title: `Need quick summary ${badgeStamp}`,
        grade: '10th Grade',
        subject: 'Physics',
        authorId: allRounder.id,
      },
    });
    for (let i = 0; i < 3; i++) {
      await ep6.noteRequestResponse.create({
        data: {
          requestId: dummyReq.id,
          authorId: allRounder.id,
          content: `Helpful answer ${i}`,
        },
      });
    }
    await ep6.$disconnect();

    const [lbNewRes, profNewRes] = await Promise.all([
      request('GET', '/api/leaderboard'),
      request('GET', `/api/users/profile?username=${encodeURIComponent(allRounderName)}`, null, { Cookie: adminCookie }),
    ]);
    const lbBadgeIds = new Set(
      ((lbNewRes.data?.leaderboard || []).find((u) => u.id === allRounder.id)?.badges || []).map((b) => b.id)
    );
    const profBadgeIds = new Set(
      (profNewRes.data?.user?.badges || []).map((b) => b.id)
    );

    const expectedNewBadges = [
      'tech_wizard',
      'language_virtuoso',
      'humanities_ace',
      'ink_pen_legend',
      'polymath_explorer',
      'senior_mentor',
      'night_owl',
      'viral_legend',
      'quest_responder',
      'archive_vault_keeper',
    ];
    const allUnlockedBoth = expectedNewBadges.every(
      (id) => lbBadgeIds.has(id) && profBadgeIds.has(id)
    );
    assert(
      allUnlockedBoth,
      'All 10 new interesting badges unlock accurately on both /api/leaderboard and /api/users/profile'
    );

    // 32. Favourite Subject One-Time Prompt, Profile Display & Settings CRUD
    console.log('\n32. Testing Favourite Subject One-Time Prompt & Settings CRUD...');
    const favName = `FavSubj_${Date.now().toString().slice(-4)}`;
    const favReg = await request('POST', '/api/auth/register', {
      username: favName,
      email: `${favName.toLowerCase()}@gmail.com`,
      password: 'StudentPass@123',
      confirmPassword: 'StudentPass@123',
      grade: '9th Grade',
    });
    if (favReg.data?.user?.id) createdUserIds.push(favReg.data.user.id);
    const favCookie = parseCookies(favReg);

    const meInitialFav = await request('GET', '/api/auth/me', null, { Cookie: favCookie });
    assert(
      meInitialFav.status === 200 &&
      meInitialFav.data.user?.favouriteSubject === null &&
      meInitialFav.data.user?.favouriteSubjectPromptSeen === false,
      'New user starts with favouriteSubject=null and favouriteSubjectPromptSeen=false (prompt triggers once)'
    );

    const invalidFavRes = await request(
      'POST',
      '/api/users/update-profile',
      { favouriteSubject: 'RocketScience', favouriteSubjectPromptSeen: true },
      { Cookie: favCookie }
    );
    assert(invalidFavRes.status === 400, 'Invalid favourite subject is rejected (400)');

    const setFavRes = await request(
      'POST',
      '/api/users/update-profile',
      { favouriteSubject: 'Physics', favouriteSubjectPromptSeen: true },
      { Cookie: favCookie }
    );
    const profAfterSet = await request(
      'GET',
      `/api/users/profile?username=${encodeURIComponent(favName)}`,
      null,
      { Cookie: favCookie }
    );
    assert(
      setFavRes.status === 200 &&
      setFavRes.data.user?.favouriteSubject === 'Physics' &&
      setFavRes.data.user?.favouriteSubjectPromptSeen === true &&
      profAfterSet.data.user?.favouriteSubject === 'Physics',
      'Saving favourite subject persists across auth session & public profile and marks prompt seen'
    );

    const changeFavRes = await request(
      'POST',
      '/api/users/update-profile',
      { favouriteSubject: 'Maths' },
      { Cookie: favCookie }
    );
    const removeFavRes = await request(
      'POST',
      '/api/users/update-profile',
      { favouriteSubject: null },
      { Cookie: favCookie }
    );
    const profAfterRemove = await request(
      'GET',
      `/api/users/profile?username=${encodeURIComponent(favName)}`,
      null,
      { Cookie: favCookie }
    );
    assert(
      changeFavRes.status === 200 &&
      changeFavRes.data.user?.favouriteSubject === 'Maths' &&
      removeFavRes.status === 200 &&
      removeFavRes.data.user?.favouriteSubject === null &&
      removeFavRes.data.user?.favouriteSubjectPromptSeen === true &&
      profAfterRemove.data.user?.favouriteSubject === null,
      'Student can change and remove favourite subject in settings without resetting prompt seen state'
    );

    console.log('\n--- ALL TEST SUITES COMPLETED ---');
    if (failures === 0) {
      console.log('SUCCESS: All automated end-to-end tests for moderation and email verification passed cleanly with 0 failures!');
    } else {
      console.error(`FAILURE: ${failures} tests failed.`);
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution error:', err);
    process.exit(1);
  } finally {
    // Cleanup of all test artifacts
    try {
      if (createdAnnId && adminCookie) {
        await request('DELETE', `/api/admin/announcements?id=${createdAnnId}`, null, { Cookie: adminCookie });
      }
      const { PrismaClient } = require('@prisma/client');
      const p = new PrismaClient();
      if (createdResourceIds.length > 0) {
        await p.activity.deleteMany({ where: { targetId: { in: createdResourceIds } } });
        await p.comment.deleteMany({ where: { resourceId: { in: createdResourceIds } } });
        await p.like.deleteMany({ where: { resourceId: { in: createdResourceIds } } });
        await p.bookmark.deleteMany({ where: { resourceId: { in: createdResourceIds } } });
        await p.resource.deleteMany({ where: { id: { in: createdResourceIds } } });
      }
      if (createdUserIds.length > 0) {
        const testEmails = (await p.user.findMany({ where: { id: { in: createdUserIds } }, select: { email: true } })).map(u => u.email);
        await p.bannedEmail.deleteMany({ where: { email: { in: testEmails } } });
        await p.comment.deleteMany({ where: { authorId: { in: createdUserIds } } });
        await p.notification.deleteMany({ where: { OR: [{ userId: { in: createdUserIds } }, { actorId: { in: createdUserIds } }] } });
        await p.activity.deleteMany({ where: { userId: { in: createdUserIds } } });
        await p.like.deleteMany({ where: { userId: { in: createdUserIds } } });
        await p.bookmark.deleteMany({ where: { userId: { in: createdUserIds } } });
        await p.resource.deleteMany({ where: { authorId: { in: createdUserIds } } });
        await p.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      if (savedEmailSnapshot !== null) {
        const eKeys = ['email_gmail_user', 'email_gmail_app_password', 'email_verification_enabled'];
        await p.appSetting.deleteMany({ where: { key: { in: eKeys } } });
        for (const row of savedEmailSnapshot) {
          await p.appSetting.create({ data: { key: row.key, value: row.value } });
        }
      }
      await p.$disconnect();
    } catch (e) {
      console.error('Cleanup error:', e);
    }
  }
}

runTests();
