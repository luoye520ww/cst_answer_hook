var resultData;
var maxcount = 0;
var data = {};
var answerData = {};
var customerAnswerData = {};
var testTotalScore;
var index = 0;
var group;
var engLishMap = ["A.", "B.", "C.", "D.", "E.", "F."];

var questtion_answers = [];

$(function () {

	addVisitCount('assessment');

	init();
	$('#next').click(function () {
		nextQestion();
	});
	$('#reback').click(function () {
		rebackQestion();
	});
	$('#submit').click(function () {
		submit();
	});
});


//当答题完成时,计算得分，并提交分数
function submit() {

	var notExist = false;
	var question_answer = questtion_answers[index];
	if (question_answer == undefined) {
		notExist = true;
		question_answer = {};
	}
	customerAnswerData[index] = $('input:radio:checked').val();
	question_answer.questionId = $('input:radio:checked').attr('name');
	question_answer.customerAnswer = customerAnswerData[index];
	if (notExist)
		questtion_answers.push(question_answer);

	var answerMap = {};
	var totalScore = 0;
	var answerValue = {};
	answerValue.group = group;
	answerValue.questionAnswers = questtion_answers;
	$.ajax({
		url: getRootPath() + '/servlet/basiclaw/question/api/test/calculateScore',
		type: "POST",
		contentType: 'application/json',
		async: false,
		dataType: "json",
		data: JSON.stringify(answerValue),
		success: function (result) {
			totalScore = result.body.score;
			var key =result.body.key;
			answerMap = result.body.answerMap;
			for (var i = 0; i < maxcount; i++) {
				var id = data[i].id;
				answerData[i] = answerMap[id];
			}
			var endTimeStr = $('#showtime').text();
			var minuteLimit = resultData.body.minuteLimit;
			var arrs = endTimeStr.split(":");
			var usedTime = minuteLimit * 60 - (arrs[0] * 60 * 60 + arrs[1] * 60 + arrs[2] * 1);

			localStorage.setItem('maxcount', maxcount);
			localStorage.setItem('data', JSON.stringify(data));
			localStorage.setItem('answerData', JSON.stringify(answerData));
			localStorage.setItem('customerAnswerData', JSON.stringify(customerAnswerData));
			localStorage.setItem('usedTime', usedTime);
			localStorage.setItem('score', totalScore);
			localStorage.setItem('key', key);
			localStorage.setItem('group', group);

			window.location.href = getRootPath() + '/frontend/public/fraction.html';
		},
		error: function (result) {
			alert("提交失敗，請重新再試。");
		}
	})


}

function init() {

	group = getQueryVariable("group");
	//var group = "PRIMARY";
	if (group == false || (group != 'TEACHER' && group != 'PRIMARY' && group != 'INTERMEDIATE' && group != 'ADVANCED' && group != 'JUNIOR_COLLEGE')) {
		alert("無法獲取到測試組別，即將回到選擇考試組別頁面，請重新選擇！");
		setTimeout(function () {
			window.location.href = getRootPath() + '/frontend/public/grade.html';
		}, 2000)
	} else {
		
		changeGroupTitle(group);
		showCase(group);
		var max = Object.keys(resultData.body.questionValues).length;
		maxcount = resultData.body.testQuestionCount;

		//data = randomArrByOut(resultData.body.questionValues);
		data = resultData.body.questionValues;

		testTotalScore = resultData.body.testTotalScore;

		initTestTime();

		//初始化渲染
		var question = data[0];
		$("#_title").html(question.text);
		$("#reback").addClass('hiddenReback');
		var questionValue = {};
		if (question.type == "MultipleChoiceQuestion") {
			$('#exericeLogo').text("單選題 01");
			for (var i = 0; i < question.m_Choices.length; i++) {
				var choice = question.m_Choices[i];
				$("ul").append("<li onclick='getCheck(this)'><input  class='radio_type' type='radio' id=" + 'radio' + question.m_ChoicesMap[choice] + " name=" + question.id + " value=" + question.m_ChoicesMap[choice] + "><div class='choice_div'>" + engLishMap[i] + " " + choice + "</div></li>");
			}

		} else if (question.type == "TrueOrFalseQuestion") {
			$('#exericeLogo').text("判斷題 01");
			$("ul").append("<li onclick='getCheck(this)'><input class='radio_type' type='radio' id='trueAnswer' name=" + question.id + " value='true'><div class='choice_div'>對</div></li>");
			$("ul").append("<li onclick='getCheck(this)'><input class='radio_type' type='radio' id='falseAnswer' name=" + question.id + " value='false'><div class='choice_div'>錯</div></li>");
		}
	}
}

function changeGroupTitle(group) {
	if ( group == 'TEACHER') {
		$('#groupTitle').text("基礎教育教師組測試");
	}else 	if (  group == 'PRIMARY') {
		$('#groupTitle').text("小學生組別測試");
	}else	if (  group == 'INTERMEDIATE' ) {
		$('#groupTitle').text("初中生組別測試");
	}else 	if (  group == 'ADVANCED' ) {
		$('#groupTitle').text("高中生組別測試");
	}else 	if ( group == 'JUNIOR_COLLEGE') {
		$('#groupTitle').text("大專生組別測試");
	}
}

//改變按鈕樣式
function changeBtnClass() {
	if (index == maxcount - 1) {
		$("#submit").removeClass('hiddenReback');
		$("#next").addClass('hiddenReback');
	} else {
		$("#submit").addClass('hiddenReback');
		$("#next").removeClass('hiddenReback');
		if (index == 0) {
			$("#reback").addClass('hiddenReback');
		} else {
			$("#reback").removeClass('hiddenReback');
		}
	}
}

//點擊下一題
function nextQestion() {
	customerAnswerData[index] = $('input:radio:checked').val();

	var notExist = false;
	var question_answer = questtion_answers[index];
	if (question_answer == undefined) {
		notExist = true;
		question_answer = {};
	}

	question_answer.questionId = $('input:radio:checked').attr('name');
	question_answer.customerAnswer = customerAnswerData[index];
	if (notExist)
		questtion_answers.push(question_answer);

	index++;

	changeBtnClass();

	initQuestionDiv();

}

function initQuestionDiv() {
	var curAnswer = customerAnswerData[index];
	var question = data[index];
	var j = index + 1;
	if (j < 10)
		j = "0" + j;
	$("#_title").html(question.text);
	if (question.type == "MultipleChoiceQuestion") {
		$('#exericeLogo').text("單選題 " + j);
		var sum = question.m_Choices.length;
		$("ul").children().remove();
		for (var i = 0; i < sum; i++) {
			var choice = question.m_Choices[i];
			$("ul").append("<li onclick='getCheck(this)'><input class='radio_type' type='radio' id=" + 'radio' + question.m_ChoicesMap[choice] + " name=" + question.id + " value=" + question.m_ChoicesMap[choice] + "><div class='choice_div'>" + engLishMap[i] + " " + choice + "</div></li>");
		}
		if (curAnswer != undefined) {
			$("#radio" + curAnswer).attr('checked', 'checked');
		}

	} else if (question.type == "TrueOrFalseQuestion") {
		$("#exericeLogo").text("判斷題 " + j);
		$("ul").children().remove();
		$("ul").append("<li onclick='getCheck(this)'><input class='radio_type' type='radio' id='trueAnswer' name=" + question.id + " value='true'><div class='choice_div'>對</div></li>");
		$("ul").append("<li onclick='getCheck(this)'><input class='radio_type' type='radio' id='falseAnswer' name=" + question.id + " value='false'><div class='choice_div'>錯</div></li>");

		if (curAnswer != undefined) {
			if (curAnswer == "true")
				$("#trueAnswer").attr('checked', 'checked');
			else
				$("#falseAnswer").attr('checked', 'checked');
		}
	}
}


function getCheck($_this) {
	var input_radio = $_this.children[0];
	input_radio.click();
}


function rebackQestion() {
	index--;
	changeBtnClass();
	initQuestionDiv();
}

function initTestTime() {
	//初始化倒数时间
	var minuteLimit = resultData.body.minuteLimit;
	var EndTime = new Date();
	EndTime.setMinutes(EndTime.getMinutes() + minuteLimit);
	var endTimeGetTime = EndTime.getTime();
	var div = document.getElementById("showtime");
	timer = setInterval(function () {
		div.innerHTML = showtime(endTimeGetTime);
	}, 995);
}


function showtime(endTimeGetTime) {
	var nowtime = new Date(); //获取当前时间
	var lefttime = endTimeGetTime - nowtime.getTime(); //距离结束时间的毫秒数
	if (lefttime >= 0) {
		lefth = Math.floor(lefttime / (1000 * 60 * 60) % 24), //计算小时数
			leftm = Math.floor(lefttime / (1000 * 60) % 60), //计算分钟数
			lefts = Math.floor(lefttime / 1000 % 60); //计算秒数
		if (lefth < 10) {
			lefth = '0' + lefth;
		}
		if (leftm < 10) {
			leftm = '0' + leftm;
		}
		if (lefts < 10) {
			lefts = '0' + lefts;
		}
		return lefth + ":" + leftm + ":" + lefts; //返回倒计时的字符串
	} else {
		clearInterval(timer);
		alert("时间到，測試結束! 即將提交答案。");
		setTimeout(function () {
			submit();
		}, 2000)
		return "00" + ":" + "00" + ":" + "00"; //返回倒计时的字符串
	}
}
//获取当前浏览器窗口高度
var windowInnerHeight = window.innerHeight;

$(window).resize(function () {
	if (window.innerHeight < windowInnerHeight) {
		$('#foot').show();
	} else {
		$('#foot').show();
	}
});

//将数组随机打乱
function randomArrByOut(arr) {
	let result = [];
	let arrTemp = [...arr]; // splice会影响原数组，复制一个新的数组，防止影响原数组
	while (arrTemp.length) {
		let index = Math.floor(Math.random() * arrTemp.length);
		result.push(arrTemp[index]);
		arrTemp.splice(index, 1);
	}
	return result;
}




function showCase(group) {
	$.ajax({
		url: getRootPath() + '/servlet/basiclaw/question/api/test/question?'
		, dataType: 'json'
		, async: false
		, type: 'get'
		, data: {
			group: group
		}
		, success: function (result) {
			resultData = result;
		}
	})
}
