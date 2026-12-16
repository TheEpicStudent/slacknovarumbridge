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

async function getSlackDisplayname(userID) {
    return app.client.users.info({user:userID})
}

app.event('message', async ({ event, slackclient, logger }) => {
    if (event.channel == process.env.SLACK_CHANNEL) {
        const username = await getSlackDisplayname(event.user)
        var coolvarname = ''
        if (lastsent != event.user) { coolvarname = `**[${username.user.profile.display_name}]**　|　`}
        lastsent = event.user
        var text = coolvarname + event.text
        text = text.replace('<@' + event.user + '>', '@' + username.user.profile.display_name)
        const replytothing = await getNovarumid(event.thread_ts)
        client.sendMessage(process.env.NOVARUM_CHANNEL, text.replace('@everyone','@/everyone'), replytothing)
    }
});

client.on('messageCreate', async (message) => {
    try {
        if (message.data.author.isBot == true) return
        if (message.data.channelId != process.env.NOVARUM_CHANNEL) return
        const pleasework = await getSlackts(message.data.replyTo)
        var final = pleasework
        console.log(final)
        setTimeout(() => {
            app.client.chat.postMessage({
                thread_ts: final,
                channel: process.env.SLACK_CHANNEL,
                markdown_text: message.content.replace('<!channel>', '@/channel').replace('<!channel|channel>', '@/channel').replace('@channel', '@/channel'),
                username: message.author.data.displayName + ' (novarum)',
                icon_url: message.author.data.avatarUrl,
                reply_broadcast: true
            })
        }, 1000);
        lastsent = null
    } catch (error) {
        console.error(error)
    }
});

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

await client.login();
console.log(`Logged in as ${client.user.tag}`);

(async () => {
  await app.start(process.env.PORT || 3000);
  app.logger.info('Slack is logged in');
})();