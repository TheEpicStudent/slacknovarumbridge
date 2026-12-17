import { Client } from '@novarum/sdk';
import sqlite3 from 'sqlite3';
import { App } from '@slack/bolt';
import env from 'dotenv'
import e from 'express';

const repliesDB = new sqlite3.Database('replies.db')

env.config()
//const testaondw = repliesDB.prepare("SELECT slackts FROM replies WHERE novarummsgid = ?",)
//testaondw.each('ff442jch8g58qmfjtrhphmy2', (err, row) => {
//    console.log(row)
//})
//testaondw.finalize()

const client = new Client({
  token: process.env.NOVARUM_BOT_TOKEN,
  baseUrl: 'https://a.novarum.me',
});

const app = new App({
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true
});

var lastsent = null
var botswitcheroo = false

async function getSlackDisplayname(userID) {
    return app.client.users.info({user:userID})
}

app.event('message', async ({ event, slackclient, logger }) => {
    if (event.channel != process.env.SLACK_CHANNEL) return;
    if (event.subtype == null || (event.subtype == "slackbot_response")) {
        const username = await getSlackDisplayname(event.user)
        var coolvarname = ''
        if (lastsent != event.user) { coolvarname = `**[${username.user.profile.display_name}]**　|　`}
        lastsent = event.user
        var text = coolvarname + event.text
        text = text.replace('<@' + event.user + '>', '@' + username.user.profile.display_name)
        const replytothing = await getNovarumid(event.thread_ts)
        var response = null
        if (replytothing == null) {
            response = await client.sendMessage(process.env.NOVARUM_CHANNEL, text.replace('@everyone','@/everyone'))
        } else {
            response = await client.sendMessage(process.env.NOVARUM_CHANNEL, text.replace('@everyone','@/everyone'), replytothing)
        }
        var starting = null
        if (coolvarname.startsWith('**[')) { starting = 1 } else if (coolvarname == '') { starting = 0 }
        addreply(event.ts, response.data.id, starting)
    } else if (event.subtype == "message_changed") {
        const msgid = await getNovarumid(event.message.ts)
        const starting = await isStarting(msgid)
        var anothercoolvarname = ''
        if (starting == 1 || starting == null) {
            const username = await getSlackDisplayname(event.message.user)
            anothercoolvarname = `**[${username.user.profile.display_name}]**　|　`
        }
        await client.rest.editMessage(process.env.NOVARUM_CHANNEL, msgid, { content: anothercoolvarname + event.message.text.replace('@everyone','@/everyone')})
    } else if (event.subtype == "message_deleted") {
        const msgid = await getNovarumid(event.deleted_ts)
        await client.rest.deleteMessage(process.env.NOVARUM_CHANNEL, msgid)
        lastsent = null
        botswitcheroo = true
        setTimeout(() => {
            botswitcheroo = false
        }, 5000);
    }
});

client.on('messageCreate', async (message) => {
    try {
        if (message.data.author.isBot == true) return
        if (message.data.channelId != process.env.NOVARUM_CHANNEL) return
        const pleasework = await getSlackts(message.data.replyTo)
        var final = pleasework
        const response = await app.client.chat.postMessage({
            thread_ts: final,
            channel: process.env.SLACK_CHANNEL,
            markdown_text: message.content.replace('<!channel>', '@/channel').replace('<!channel|channel>', '@/channel').replace('@channel', '@/channel'),
            username: message.author.data.displayName + ' (novarum)',
            icon_url: message.author.data.avatarUrl,
            reply_broadcast: true
        })
        lastsent = null
        addreply(response.ts, message.data.id, null)
    } catch (error) {
        console.error(error)
    }
});

client.on('messageUpdate', async (message) => {
    try {
        if (message.author.bot) return;
        const slackMessage = await getSlackts(message.data.id)
        const response = await app.client.chat.update({
            ts: slackMessage,
            channel: process.env.SLACK_CHANNEL,
            markdown_text: message.content.replace('<!channel>', '@/channel').replace('<!channel|channel>', '@/channel').replace('@channel', '@/channel') + ' *(edited)*',
        })
    } catch (error) {
        console.error(error)
    }
})

client.on('messageDelete', async (message) => {
    try {
        if (botswitcheroo) return;
        const slackMessage = await getSlackts(message.id)
        const response = await app.client.chat.delete({
            ts: slackMessage,
            channel: process.env.SLACK_CHANNEL,
        })
    } catch (error) {
        console.error(error)
    }
})

async function getSlackts(msgid) {
    return new Promise((resolve, reject) => {
        repliesDB.get(
            'SELECT slackts FROM replies WHERE novarummsgid = ?',
            [msgid],
            (err, row) => {
                if (err) return reject(err);
                resolve(row ? row.slackts : null);
            }
        );
    });
}

async function getNovarumid(ts) {
    return new Promise((resolve, reject) => {
        repliesDB.get(
            'SELECT novarummsgid FROM replies WHERE slackts = ?',
            [ts],
            (err, row) => {
                if (err) return reject(err);
                resolve(row ? row.novarummsgid : null);
            }
        );
    });
}

async function isStarting(msgid) {
    return new Promise((resolve, reject) => {
        repliesDB.get(
            'SELECT starting FROM replies WHERE novarummsgid = ?',
            [msgid],
            (err, row) => {
                if (err) return reject(err);
                resolve(row ? row.starting : null);
            }
        );
    });
}

async function addreply(ts, msgid, starting) {
    repliesDB.run(`INSERT INTO 'replies' ('novarummsgid', 'slackts', 'starting') VALUES (?, ?, ?)`, [msgid, ts, starting], (err) => {
        if (err) console.error(err);
    })
}

await client.login();
console.log(`Logged in as ${client.user.tag}`);

(async () => {
  await app.start(process.env.PORT || 3000);
  app.logger.info('Slack is logged in');
})();